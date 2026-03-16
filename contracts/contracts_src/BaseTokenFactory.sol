// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./PunchpadToken.sol";
import "./BaseTunnel.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title BaseTokenFactory
 * @notice Factory contract for deploying tokens on Base
 * @dev Deploys tokens and registers them with the shared BaseTunnel
 */
contract BaseTokenFactory is Ownable {
    BaseTunnel public immutable tunnel;
    address public constant SOMNIA_CHAIN_ID = address(0x50312); // Somnia chain identifier

    mapping(address => bool) public isDeployedToken; // baseToken => deployed
    mapping(address => address) public somniaToBaseToken; // somniaToken => baseToken
    mapping(address => address) public baseToSomniaToken; // baseToken => somniaToken

    event TokenDeployed(
        address indexed somniaToken,
        address indexed baseToken,
        string name,
        string symbol
    );

    constructor(address _tunnel, address initialOwner) Ownable(initialOwner) {
        tunnel = BaseTunnel(_tunnel);
    }

    /**
     * @notice Deploy a token on Base (called by backend after Somnia launch)
     * @param name Token name
     * @param symbol Token symbol
     * @param somniaTokenAddress Token address on Somnia
     * @return baseToken Address of deployed Base token
     */
    function deployToken(
        string memory name,
        string memory symbol,
        address somniaTokenAddress
    ) external onlyOwner returns (address baseToken) {
        require(
            somniaToBaseToken[somniaTokenAddress] == address(0),
            "BaseTokenFactory: token already deployed"
        );

        // Deploy token (owner will be tunnel)
        PunchpadToken token = new PunchpadToken(
            name,
            symbol,
            address(tunnel)
        );
        baseToken = address(token);

        // Store mappings
        somniaToBaseToken[somniaTokenAddress] = baseToken;
        baseToSomniaToken[baseToken] = somniaTokenAddress;
        isDeployedToken[baseToken] = true;

        // Register with tunnel
        tunnel.registerToken(somniaTokenAddress, baseToken, SOMNIA_CHAIN_ID);

        emit TokenDeployed(somniaTokenAddress, baseToken, name, symbol);
    }
}
