// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./PunchpadToken.sol";
import "./BaseTokenFactory.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title BaseTunnel
 * @notice Single shared tunnel contract for cross-chain token transfers (Base side)
 * @dev Handles minting/burning for all tokens bridged from Somnia
 */
contract BaseTunnel is Ownable {
    BaseTokenFactory public factory;
    
    // Token mappings: somniaToken -> baseToken
    mapping(address => address) public somniaToBaseToken;
    mapping(address => address) public baseToSomniaToken;

    event TokenRegistered(
        address indexed somniaToken,
        address indexed baseToken,
        address indexed sourceChain
    );
    
    event TokensMinted(
        address indexed somniaToken,
        address indexed baseToken,
        address indexed sourceChain,
        uint256 amount,
        address recipient
    );
    
    event TokensBurned(
        address indexed somniaToken,
        address indexed baseToken,
        address indexed destinationChain,
        uint256 amount,
        address sender,
        address recipient
    );

    constructor(address _factory, address initialOwner) Ownable(initialOwner) {
        if (_factory != address(0)) {
            factory = BaseTokenFactory(_factory);
        }
    }

    /**
     * @notice Set factory address (only if not already set)
     * @param _factory Factory address
     */
    function setFactory(address _factory) external onlyOwner {
        require(address(factory) == address(0), "BaseTunnel: factory already set");
        factory = BaseTokenFactory(_factory);
    }

    /**
     * @notice Register a token pair (called by factory after deployment)
     * @param somniaToken Token address on Somnia
     * @param baseToken Token address on Base
     * @param sourceChain Source chain identifier (Somnia)
     */
    function registerToken(
        address somniaToken,
        address baseToken,
        address sourceChain
    ) external {
        require(
            msg.sender == address(factory),
            "BaseTunnel: only factory can register"
        );
        
        somniaToBaseToken[somniaToken] = baseToken;
        baseToSomniaToken[baseToken] = somniaToken;
        
        emit TokenRegistered(somniaToken, baseToken, sourceChain);
    }

    /**
     * @notice Mint tokens after lock on Somnia (relayer only)
     * @param baseToken Token address on Base
     * @param amount Amount to mint
     * @param recipient Recipient address
     */
    function mint(
        address baseToken,
        uint256 amount,
        address recipient
    ) external onlyOwner {
        address somniaToken = baseToSomniaToken[baseToken];
        require(somniaToken != address(0), "BaseTunnel: token not registered");
        
        PunchpadToken token = PunchpadToken(baseToken);
        token.mint(recipient, amount);
        
        emit TokensMinted(
            somniaToken,
            baseToken,
            address(0x50312), // Somnia chain ID
            amount,
            recipient
        );
    }

    /**
     * @notice Burn tokens to go back to Somnia (public)
     * @param baseToken Token address on Base
     * @param destinationChain Destination chain identifier (Somnia)
     * @param amount Amount to burn
     * @param recipient Recipient address on destination chain (can be different from sender)
     */
    function burn(
        address baseToken,
        address destinationChain,
        uint256 amount,
        address recipient
    ) external {
        address somniaToken = baseToSomniaToken[baseToken];
        require(somniaToken != address(0), "BaseTunnel: token not registered");
        
        PunchpadToken token = PunchpadToken(baseToken);
        token.burnFrom(msg.sender, amount);
        
        emit TokensBurned(
            somniaToken,
            baseToken,
            destinationChain,
            amount,
            msg.sender,
            recipient
        );
    }
}
