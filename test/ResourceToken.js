
const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ResourceToken", function () {
    let resourceToken;
  let owner;
let user1;
let user2;

    beforeEach(async function () {
       [owner, user1, user2] = await ethers.getSigners();

        const ResourceToken = await ethers.getContractFactory("ResourceToken");
        resourceToken = await ResourceToken.deploy();
        await resourceToken.waitForDeployment();
    });

    it("should mint a Common token to the caller", async function () {
        await resourceToken.connect(user1).mintCommon();

        expect(await resourceToken.ownerOf(1)).to.equal(user1.address);
    });

    // NEW TEST 1
    it("should define the correct maximum supplies", async function () {
        expect(await resourceToken.maxSupply(0)).to.equal(0);
        expect(await resourceToken.maxSupply(1)).to.equal(100);
        expect(await resourceToken.maxSupply(2)).to.equal(30);
        expect(await resourceToken.maxSupply(3)).to.equal(10);
        expect(await resourceToken.maxSupply(4)).to.equal(1);
    });

    // NEW TEST 2
    it("should track the number of Common tokens", async function () {
        await resourceToken.connect(user1).mintCommon();

        expect(await resourceToken.raritySupply(0)).to.equal(1);
    });

    it("should allow a user to own exactly 4 resources", async function () {
        for (let i = 0; i < 4; i++) {
            await resourceToken.connect(user1).mintCommon();
        }

        expect(await resourceToken.resourceCount(user1.address)).to.equal(4);
    });

    it("should reject minting a fifth resource", async function () {
        for (let i = 0; i < 4; i++) {
            await resourceToken.connect(user1).mintCommon();
        }

        await expect(
            resourceToken.connect(user1).mintCommon()
        ).to.be.revertedWith("Maximum possession limit reached");
    });

    it("should update possession counts after a transfer", async function () {
        await resourceToken.connect(user1).mintCommon();

        await resourceToken.connect(user1).transferFrom(
            user1.address,
            owner.address,
            1
        );

        expect(await resourceToken.resourceCount(user1.address)).to.equal(0);
        expect(await resourceToken.resourceCount(owner.address)).to.equal(1);
    });
it("should reject transfers to a wallet already holding 4 resources", async function () {
    // Owner receives 4 resources
    for (let i = 0; i < 4; i++) {
        await resourceToken.connect(owner).mintCommon();
    }

    // User1 receives one resource
    await resourceToken.connect(user1).mintCommon();

    // User1 tries to transfer it to the full wallet
    await expect(
        resourceToken.connect(user1).transferFrom(
            user1.address,
            owner.address,
            5
        )
    ).to.be.revertedWith("Maximum possession limit reached");

    expect(await resourceToken.resourceCount(owner.address)).to.equal(4);
    expect(await resourceToken.resourceCount(user1.address)).to.equal(1);
});
it("should fuse 3 Common resources into 1 Uncommon resource", async function () {
    // Mint 3 Common resources
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // Fuse them
    await resourceToken.connect(user1).fuse(1, 2, 3);

    // The original resources should no longer exist
    await expect(resourceToken.ownerOf(1)).to.be.reverted;
    await expect(resourceToken.ownerOf(2)).to.be.reverted;
    await expect(resourceToken.ownerOf(3)).to.be.reverted;

    // The new Uncommon resource should belong to user1
    expect(await resourceToken.ownerOf(4)).to.equal(user1.address);

    // Supply counters should be updated
    expect(await resourceToken.raritySupply(0)).to.equal(0); // Common
    expect(await resourceToken.raritySupply(1)).to.equal(1); // Uncommon

    // User1 should now own only 1 resource
    expect(await resourceToken.resourceCount(user1.address)).to.equal(1);
});
it("should reject fusion if the caller does not own the resources", async function () {
    // User1 receives 3 Common resources
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // Owner tries to fuse User1's resources
    await expect(
        resourceToken.connect(owner).fuse(1, 2, 3)
    ).to.be.revertedWith("Not the owner");

    // Original resources must remain intact
    expect(await resourceToken.ownerOf(1)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(2)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(3)).to.equal(user1.address);
});
it("should reject fusion of resources with different rarities", async function () {
    // Create 3 Common resources
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // Fuse them into 1 Uncommon resource (token 4)
    await resourceToken.connect(user1).fuse(1, 2, 3);

    // Create 2 additional Common resources (tokens 5 and 6)
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // Try to fuse 1 Uncommon with 2 Commons
    await expect(
        resourceToken.connect(user1).fuse(4, 5, 6)
    ).to.be.revertedWith("Resources must have the same rarity");

    // All 3 resources must remain intact
    expect(await resourceToken.ownerOf(4)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(5)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(6)).to.equal(user1.address);
});
it("should fuse 3 Uncommon resources into 1 Rare resource", async function () {

    // User1 creates the first Uncommon resource
    for (let i = 0; i < 3; i++) {
        await resourceToken.connect(user1).mintCommon();
    }
    await resourceToken.connect(user1).fuse(1, 2, 3);

    // User1 creates the second Uncommon resource
    for (let i = 0; i < 3; i++) {
        await resourceToken.connect(user1).mintCommon();
    }
    await resourceToken.connect(user1).fuse(5, 6, 7);

    // User2 creates the third Uncommon resource
    for (let i = 0; i < 3; i++) {
        await resourceToken.connect(user2).mintCommon();
    }
    await resourceToken.connect(user2).fuse(9, 10, 11);

    // User2 transfers the Uncommon resource to User1
    await resourceToken.connect(user2).transferFrom(
        user2.address,
        user1.address,
        12
    );

    // User1 now fuses all 3 Uncommon resources
    await resourceToken.connect(user1).fuse(4, 8, 12);

    // The Rare resource should be token 13
    expect(await resourceToken.ownerOf(13)).to.equal(user1.address);

    // Check rarity supplies
    expect(await resourceToken.raritySupply(0)).to.equal(0);
    expect(await resourceToken.raritySupply(1)).to.equal(0);
    expect(await resourceToken.raritySupply(2)).to.equal(1);

    // User1 should own exactly 1 resource
    expect(await resourceToken.resourceCount(user1.address)).to.equal(1);

    // User2 should own no resources
    expect(await resourceToken.resourceCount(user2.address)).to.equal(0);
});


it("should enforce the Uncommon supply limit", async function () {

    const signers = await ethers.getSigners();

    // Create 100 Uncommon resources using 100 different wallets
    for (let i = 0; i < 100; i++) {
        const user = signers[i + 1];
        const firstToken = i * 4 + 1;

        await resourceToken.connect(user).mintCommon();
        await resourceToken.connect(user).mintCommon();
        await resourceToken.connect(user).mintCommon();

        await resourceToken.connect(user).fuse(
            firstToken,
            firstToken + 1,
            firstToken + 2
        );
    }

    // Confirm that the Uncommon supply is at its limit
    expect(await resourceToken.raritySupply(1)).to.equal(100);

    // The 101st wallet creates three Common resources
    const extraUser = signers[101];

    await resourceToken.connect(extraUser).mintCommon();
    await resourceToken.connect(extraUser).mintCommon();
    await resourceToken.connect(extraUser).mintCommon();

    // Fusion must fail because Uncommon supply is full
    await expect(
        resourceToken.connect(extraUser).fuse(401, 402, 403)
    ).to.be.revertedWith("Maximum supply reached");

    // The failed fusion must not destroy the three Common resources
    expect(await resourceToken.ownerOf(401)).to.equal(extraUser.address);
    expect(await resourceToken.ownerOf(402)).to.equal(extraUser.address);
    expect(await resourceToken.ownerOf(403)).to.equal(extraUser.address);

    // Supply must remain unchanged
    expect(await resourceToken.raritySupply(1)).to.equal(100);
});
it("should reject fusion when the same token is used more than once", async function () {
    await resourceToken.connect(user1).mintCommon();

    await expect(
        resourceToken.connect(user1).fuse(1, 1, 1)
    ).to.be.reverted;
});
});
