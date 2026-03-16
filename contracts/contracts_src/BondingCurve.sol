// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title BondingCurve
 * @notice Bonding curve pricing mechanism for token launches
 * @dev Implements pumpfun-style bonding curve: price increases as tokens are bought
 */
library BondingCurve {
    /**
     * @notice Calculate price to buy tokens
     * @param tokensSold Current number of tokens sold
     * @param amount Amount of tokens to buy
     * @return cost Cost in WSOMI/ETH to buy the tokens
     */
    function getBuyPrice(uint256 tokensSold, uint256 amount) internal pure returns (uint256 cost) {
        uint256 tokensSoldAfter = tokensSold + amount;
        uint256 areaAfter = getArea(tokensSoldAfter);
        uint256 areaBefore = getArea(tokensSold);
        cost = areaAfter - areaBefore;
    }

    /**
     * @notice Calculate price to sell tokens
     * @param tokensSold Current number of tokens sold
     * @param amount Amount of tokens to sell
     * @return proceeds Proceeds in WSOMI/ETH from selling the tokens
     */
    function getSellPrice(uint256 tokensSold, uint256 amount) internal pure returns (uint256 proceeds) {
        require(tokensSold >= amount, "BondingCurve: insufficient tokens sold");
        uint256 tokensSoldAfter = tokensSold - amount;
        uint256 areaBefore = getArea(tokensSold);
        uint256 areaAfter = getArea(tokensSoldAfter);
        proceeds = areaBefore - areaAfter;
    }

    /**
     * @notice Calculate area under the curve (integral)
     * @param tokensSold Number of tokens sold
     * @return area Area under the curve
     */
    function getArea(uint256 tokensSold) internal pure returns (uint256 area) {
        // Linear bonding curve: price = tokensSold * priceIncreasePerToken
        // Area = integral(price) = (tokensSold^2) / 2 * priceIncreasePerToken
        // Simplified: area = tokensSold^2 / 2 (assuming priceIncreasePerToken = 1)
        // For pumpfun-style: area = (tokensSold * (tokensSold + 1)) / 2
        area = (tokensSold * (tokensSold + 1)) / 2;
    }
}
