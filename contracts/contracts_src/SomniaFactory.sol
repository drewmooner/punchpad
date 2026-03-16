// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./PunchpadToken.sol";
import "./BondingCurve.sol";
import "./interfaces/IUniswapV2Router02.sol";
import "./interfaces/IUniswapV2Factory.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title SomniaFactory
 * @notice Factory contract for launching tokens on Somnia with bonding curve and DEX migration
 * @dev Handles token launches, liquidity seeding, tunnel lock/unlock with generic destination chains
 */
contract SomniaFactory is Ownable {
    using SafeERC20 for IERC20;

    IUniswapV2Factory public immutable v2Factory;
    IUniswapV2Router02 public immutable v2Router;
    IERC20 public immutable wsomi;
    address public protocolWallet;
    address public somniaTunnel;

    uint256 public constant LAUNCH_FEE = 1 ether; // 1 STT
    uint256 public constant MAX_DEPLOYER_ALLOCATION = 50; // Max 50% for deployer
    uint256 public constant VIRTUAL_WSOMI_RESERVE = 1 ether; // Virtual WSOMI reserve for bonding curve
    uint256 public constant VIRTUAL_TOKEN_RESERVE = 1_000_000 ether; // Virtual token reserve

    struct TokenInfo {
        bool exists;
        bool migrated; // Whether bonding curve completed and migrated to DEX
        uint256 tokensSold; // Tokens sold through bonding curve
        uint256 virtualWSOMI; // Virtual WSOMI in bonding curve
        uint256 virtualTokens; // Virtual tokens in bonding curve
        address pair; // DEX pair address (after migration)
    }

    mapping(address => bool) public isLaunchedToken;
    mapping(address => TokenInfo) public tokenInfo;
    mapping(address => uint256) public lockedBalances; // token => locked amount
    mapping(address => address) public relayer; // token => relayer address

    event TokenLaunched(
        address indexed tokenAddress,
        address indexed deployer,
        string name,
        string symbol,
        uint256 totalSupply,
        uint256 deployerAllocation,
        uint256 liquidityAmount,
        address[] destinationChains  // Chain IDs to deploy to
    );
    
    event TokensBought(
        address indexed tokenAddress,
        address indexed buyer,
        uint256 tokensBought,
        uint256 wsomiPaid
    );
    
    event TokensSold(
        address indexed tokenAddress,
        address indexed seller,
        uint256 tokensSold,
        uint256 wsomiReceived
    );
    
    event BondingCurveMigrated(
        address indexed tokenAddress,
        address indexed pair,
        uint256 tokensAdded,
        uint256 wsomiAdded
    );
    
    event TokensLocked(
        address indexed tokenAddress,
        uint256 amount,
        address indexed destinationChain,
        address indexed recipient
    );
    
    event TokensUnlocked(
        address indexed tokenAddress,
        uint256 amount,
        address indexed recipient
    );

    constructor(
        address _v2Factory,
        address _v2Router,
        address _wsomi,
        address _protocolWallet,
        address _somniaTunnel,
        address initialOwner
    ) Ownable(initialOwner) {
        v2Factory = IUniswapV2Factory(_v2Factory);
        v2Router = IUniswapV2Router02(_v2Router);
        wsomi = IERC20(_wsomi);
        protocolWallet = _protocolWallet;
        somniaTunnel = _somniaTunnel;
    }

    /**
     * @notice Launch a new token on Somnia
     * @param name Token name
     * @param symbol Token symbol
     * @param supply Total supply
     * @param liquidityAmount Amount of WSOMI for initial liquidity
     * @param deployerAllocationPercent Percentage of supply for deployer (0-50)
     * @param destinationChains Array of chain IDs to deploy to (e.g., [Base chain ID])
     * @return tokenAddress Address of deployed token
     */
    function launch(
        string memory name,
        string memory symbol,
        uint256 supply,
        uint256 liquidityAmount,
        uint256 deployerAllocationPercent,
        address[] memory destinationChains
    ) external payable returns (address tokenAddress) {
        require(msg.value == LAUNCH_FEE, "SomniaFactory: incorrect launch fee");
        require(liquidityAmount > 0, "SomniaFactory: liquidity must be > 0");
        require(
            deployerAllocationPercent <= MAX_DEPLOYER_ALLOCATION,
            "SomniaFactory: deployer allocation too high"
        );

        // Transfer launch fee to protocol wallet
        payable(protocolWallet).transfer(LAUNCH_FEE);

        // Deploy token
        PunchpadToken token = new PunchpadToken(name, symbol, address(this));
        tokenAddress = address(token);

        // Calculate allocations
        uint256 deployerAllocation = (supply * deployerAllocationPercent) / 100;
        uint256 liquidityTokens = supply - deployerAllocation;

        // Mint tokens
        if (deployerAllocation > 0) {
            token.mint(msg.sender, deployerAllocation);
        }
        // Mint tokens to factory for bonding curve (not to DEX yet)
        token.mint(address(this), liquidityTokens);

        // Transfer initial WSOMI seed to factory for bonding curve
        wsomi.safeTransferFrom(msg.sender, address(this), liquidityAmount);

        isLaunchedToken[tokenAddress] = true;
        
        // Initialize bonding curve state
        // Start with virtual reserves + initial WSOMI seed
        tokenInfo[tokenAddress] = TokenInfo({
            exists: true,
            migrated: false,
            tokensSold: 0,
            virtualWSOMI: VIRTUAL_WSOMI_RESERVE + liquidityAmount, // Add initial seed
            virtualTokens: VIRTUAL_TOKEN_RESERVE, // All tokens available for bonding curve
            pair: address(0)
        });

        emit TokenLaunched(
            tokenAddress,
            msg.sender,
            name,
            symbol,
            supply,
            deployerAllocation,
            liquidityAmount,
            destinationChains
        );
    }

    /**
     * @notice Buy tokens through bonding curve
     * @param tokenAddress Token address
     * @param wsomiAmount Amount of WSOMI to spend
     * @return tokensBought Amount of tokens bought
     */
    function buy(address tokenAddress, uint256 wsomiAmount) external returns (uint256 tokensBought) {
        TokenInfo storage info = tokenInfo[tokenAddress];
        require(info.exists && !info.migrated, "SomniaFactory: token not in bonding curve");

        // Calculate tokens to buy using bonding curve
        tokensBought = getTokensOut(wsomiAmount, info.virtualWSOMI, info.virtualTokens);
        require(tokensBought > 0, "SomniaFactory: insufficient output");

        // Update bonding curve state
        info.virtualWSOMI += wsomiAmount;
        info.virtualTokens -= tokensBought;
        info.tokensSold += tokensBought;

        // Transfer WSOMI from buyer
        wsomi.safeTransferFrom(msg.sender, address(this), wsomiAmount);

        // Mint tokens to buyer
        PunchpadToken(tokenAddress).mint(msg.sender, tokensBought);

        // Check if bonding curve is complete (all virtual tokens sold)
        if (info.virtualTokens == 0) {
            _migrateToDEX(tokenAddress);
        }

        emit TokensBought(tokenAddress, msg.sender, tokensBought, wsomiAmount);
    }

    /**
     * @notice Sell tokens through bonding curve
     * @param tokenAddress Token address
     * @param tokenAmount Amount of tokens to sell
     * @return wsomiReceived Amount of WSOMI received
     */
    function sell(address tokenAddress, uint256 tokenAmount) external returns (uint256 wsomiReceived) {
        TokenInfo storage info = tokenInfo[tokenAddress];
        require(info.exists && !info.migrated, "SomniaFactory: token not in bonding curve");

        // Calculate WSOMI to receive using bonding curve
        wsomiReceived = getWSOMIOut(tokenAmount, info.virtualWSOMI, info.virtualTokens);
        require(wsomiReceived > 0, "SomniaFactory: insufficient output");
        require(info.virtualWSOMI >= wsomiReceived, "SomniaFactory: insufficient WSOMI reserve");

        // Update bonding curve state
        info.virtualWSOMI -= wsomiReceived;
        info.virtualTokens += tokenAmount;
        info.tokensSold -= tokenAmount;

        // Burn tokens from seller
        PunchpadToken(tokenAddress).burnFrom(msg.sender, tokenAmount);

        // Transfer WSOMI to seller
        wsomi.safeTransfer(msg.sender, wsomiReceived);

        emit TokensSold(tokenAddress, msg.sender, tokenAmount, wsomiReceived);
    }

    /**
     * @notice Get tokens out for WSOMI in (bonding curve calculation)
     */
    function getTokensOut(uint256 wsomiIn, uint256 virtualWSOMI, uint256 virtualTokens) public pure returns (uint256) {
        // Constant product formula: (virtualWSOMI + wsomiIn) * (virtualTokens - tokensOut) = virtualWSOMI * virtualTokens
        // tokensOut = (wsomiIn * virtualTokens) / (virtualWSOMI + wsomiIn)
        return (wsomiIn * virtualTokens) / (virtualWSOMI + wsomiIn);
    }

    /**
     * @notice Get WSOMI out for tokens in (bonding curve calculation)
     */
    function getWSOMIOut(uint256 tokensIn, uint256 virtualWSOMI, uint256 virtualTokens) public pure returns (uint256) {
        // Constant product formula: (virtualWSOMI - wsomiOut) * (virtualTokens + tokensIn) = virtualWSOMI * virtualTokens
        // wsomiOut = (tokensIn * virtualWSOMI) / (virtualTokens + tokensIn)
        return (tokensIn * virtualWSOMI) / (virtualTokens + tokensIn);
    }

    /**
     * @notice Migrate bonding curve to DEX when complete
     */
    function _migrateToDEX(address tokenAddress) internal {
        TokenInfo storage info = tokenInfo[tokenAddress];
        require(!info.migrated, "SomniaFactory: already migrated");

        // Get accumulated WSOMI from bonding curve
        uint256 wsomiReserve = info.virtualWSOMI - VIRTUAL_WSOMI_RESERVE;
        uint256 tokenReserve = VIRTUAL_TOKEN_RESERVE - info.virtualTokens;

        // Create DEX pair if it doesn't exist
        address pair = v2Factory.getPair(tokenAddress, address(wsomi));
        if (pair == address(0)) {
            pair = v2Factory.createPair(tokenAddress, address(wsomi));
        }

        // Approve router
        PunchpadToken(tokenAddress).approve(address(v2Router), tokenReserve);
        wsomi.safeIncreaseAllowance(address(v2Router), wsomiReserve);

        // Add liquidity to DEX
        v2Router.addLiquidity(
            tokenAddress,
            address(wsomi),
            tokenReserve,
            wsomiReserve,
            (tokenReserve * 95) / 100,
            (wsomiReserve * 95) / 100,
            address(this),
            block.timestamp + 300
        );

        info.migrated = true;
        info.pair = pair;

        emit BondingCurveMigrated(tokenAddress, pair, tokenReserve, wsomiReserve);
    }

    /**
     * @notice Lock tokens for tunneling to destination chain
     * @param tokenAddress Token address
     * @param amount Amount to lock
     * @param destinationChain Destination chain identifier (address format)
     * @param recipient Recipient address on destination chain
     */
    function lockForTunnel(
        address tokenAddress,
        uint256 amount,
        address destinationChain,
        address recipient
    ) external {
        require(isLaunchedToken[tokenAddress], "SomniaFactory: not a launched token");
        
        IERC20(tokenAddress).safeTransferFrom(msg.sender, address(this), amount);
        lockedBalances[tokenAddress] += amount;

        emit TokensLocked(tokenAddress, amount, destinationChain, recipient);
    }

    /**
     * @notice Unlock tokens from destination chain tunnel (relayer only)
     * @param tokenAddress Token address
     * @param amount Amount to unlock
     * @param recipient Recipient address
     */
    function unlockFromTunnel(
        address tokenAddress,
        uint256 amount,
        address recipient
    ) external {
        require(isLaunchedToken[tokenAddress], "SomniaFactory: not a launched token");
        require(
            relayer[tokenAddress] == msg.sender || relayer[tokenAddress] == address(0),
            "SomniaFactory: not authorized relayer"
        );
        require(
            lockedBalances[tokenAddress] >= amount,
            "SomniaFactory: insufficient locked balance"
        );

        lockedBalances[tokenAddress] -= amount;
        IERC20(tokenAddress).safeTransfer(recipient, amount);

        emit TokensUnlocked(tokenAddress, amount, recipient);
    }

    /**
     * @notice Set relayer for a token (owner only)
     * @param tokenAddress Token address
     * @param _relayer Relayer address
     */
    function setRelayer(address tokenAddress, address _relayer) external onlyOwner {
        relayer[tokenAddress] = _relayer;
    }

    /**
     * @notice Update protocol wallet (owner only)
     * @param _protocolWallet New protocol wallet address
     */
    function setProtocolWallet(address _protocolWallet) external onlyOwner {
        protocolWallet = _protocolWallet;
    }

    /**
     * @notice Update Somnia tunnel address (owner only)
     * @param _somniaTunnel New tunnel address
     */
    function setSomniaTunnel(address _somniaTunnel) external onlyOwner {
        somniaTunnel = _somniaTunnel;
    }
}
