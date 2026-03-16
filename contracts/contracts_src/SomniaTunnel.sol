// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./PunchpadToken.sol";
import "./SomniaFactory.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title SomniaTunnel
 * @notice Single shared tunnel contract for cross-chain token transfers (Somnia side)
 * @dev Handles minting/burning for tokens bridged from other chains
 */
contract SomniaTunnel is Ownable {
    SomniaFactory public immutable factory;
    
    // Token mappings: destinationToken (on other chain) -> somniaToken
    mapping(address => address) public destinationToSomniaToken;
    mapping(address => address) public somniaToDestinationToken;

    event TokenRegistered(
        address indexed somniaToken,
        address indexed destinationToken,
        address indexed destinationChain
    );
    
    event TokensMinted(
        address indexed somniaToken,
        address indexed destinationToken,
        address indexed destinationChain,
        uint256 amount,
        address recipient
    );
    
    event TokensBurned(
        address indexed somniaToken,
        address indexed destinationChain,
        uint256 amount,
        address indexed sender,
        address recipient
    );

    constructor(address _factory, address initialOwner) Ownable(initialOwner) {
        factory = SomniaFactory(_factory);
    }

    /**
     * @notice Register a token pair (called by factory after launch)
     * @param somniaToken Token address on Somnia
     * @param destinationToken Token address on destination chain
     * @param destinationChain Destination chain identifier
     */
    function registerToken(
        address somniaToken,
        address destinationToken,
        address destinationChain
    ) external {
        require(
            msg.sender == address(factory),
            "SomniaTunnel: only factory can register"
        );
        
        destinationToSomniaToken[destinationToken] = somniaToken;
        somniaToDestinationToken[somniaToken] = destinationToken;
        
        emit TokenRegistered(somniaToken, destinationToken, destinationChain);
    }

    /**
     * @notice Mint tokens after lock on destination chain (relayer only)
     * @param somniaToken Token address on Somnia
     * @param destinationToken Token address on destination chain
     * @param destinationChain Destination chain identifier
     * @param amount Amount to mint
     * @param recipient Recipient address
     */
    function mint(
        address somniaToken,
        address destinationToken,
        address destinationChain,
        uint256 amount,
        address recipient
    ) external onlyOwner {
        require(
            destinationToSomniaToken[destinationToken] == somniaToken,
            "SomniaTunnel: token not registered"
        );
        
        PunchpadToken token = PunchpadToken(somniaToken);
        token.mint(recipient, amount);
        
        emit TokensMinted(
            somniaToken,
            destinationToken,
            destinationChain,
            amount,
            recipient
        );
    }

    /**
     * @notice Burn tokens to go back to destination chain (public)
     * @param somniaToken Token address on Somnia
     * @param destinationChain Destination chain identifier
     * @param amount Amount to burn
     * @param recipient Recipient address on destination chain
     */
    function burn(
        address somniaToken,
        address destinationChain,
        uint256 amount,
        address recipient
    ) external {
        require(
            somniaToDestinationToken[somniaToken] != address(0),
            "SomniaTunnel: token not registered"
        );
        
        PunchpadToken token = PunchpadToken(somniaToken);
        token.burnFrom(msg.sender, amount);
        
        emit TokensBurned(
            somniaToken,
            destinationChain,
            amount,
            msg.sender,
            recipient
        );
    }
}
