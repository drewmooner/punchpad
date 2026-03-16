// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title WSOMI
 * @notice Wrapped Somnia Token - WETH-style wrap contract for testnet
 * @dev STT wraps to WSOMI at 1:5000 ratio. On mainnet this would be real wrapped SOMI.
 */
contract WSOMI is ERC20 {
    uint256 public constant EXCHANGE_RATE = 5000; // 1 STT = 5000 WSOMI

    event Deposit(address indexed account, uint256 sttAmount, uint256 wsomiAmount);
    event Withdrawal(address indexed account, uint256 wsomiAmount, uint256 sttAmount);

    constructor() ERC20("Wrapped Somnia", "WSOMI") {}

    /**
     * @notice Deposit native STT and receive WSOMI
     * @dev 1 STT = 5000 WSOMI
     */
    function deposit() public payable {
        uint256 wsomiAmount = msg.value * EXCHANGE_RATE;
        _mint(msg.sender, wsomiAmount);
        emit Deposit(msg.sender, msg.value, wsomiAmount);
    }

    /**
     * @notice Withdraw WSOMI and receive native STT
     * @param amount Amount of WSOMI to withdraw
     * @dev Returns amount / 5000 STT
     */
    function withdraw(uint256 amount) public {
        require(amount % EXCHANGE_RATE == 0, "WSOMI: amount must be multiple of exchange rate");
        uint256 sttAmount = amount / EXCHANGE_RATE;
        _burn(msg.sender, amount);
        payable(msg.sender).transfer(sttAmount);
        emit Withdrawal(msg.sender, amount, sttAmount);
    }

    /**
     * @notice Receive function for direct STT deposits
     */
    receive() external payable {
        deposit();
    }
}
