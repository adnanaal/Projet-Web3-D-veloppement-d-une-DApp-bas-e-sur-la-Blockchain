const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ResourceToken", function () {
    let resourceToken;
    let owner;
    let user1;

    beforeEach(async function () {
        [owner, user1] = await ethers.getSigners();

        const ResourceToken = await ethers.getContractFactory("ResourceToken");
        resourceToken = await ResourceToken.deploy();
        await resourceToken.waitForDeployment();
    });

    it("should mint a Common token to the caller", async function () {
        await resourceToken.connect(user1).mintCommon();

        expect(await resourceToken.ownerOf(1)).to.equal(user1.address);
    });
});