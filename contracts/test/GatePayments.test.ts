import { expect } from 'chai';
import { ethers } from 'hardhat';

describe('GatePayments', () => {
  async function deployFixture() {
    const [owner, creator, buyer, other] = await ethers.getSigners();
    const Token = await ethers.getContractFactory('TestUSDC');
    const token = await Token.deploy();
    const Payments = await ethers.getContractFactory('GatePayments');
    const payments = await Payments.deploy(await token.getAddress());
    const listingId = ethers.id('sample-link');
    await payments.connect(creator).registerListing(listingId, 25_000_000n);
    await token.mint(buyer.address, 50_000_000n);
    return { owner, creator, buyer, other, token, payments, listingId };
  }

  it('moves exact USDC to the creator and emits verifiable purchase data', async () => {
    const { creator, buyer, token, payments, listingId } = await deployFixture();
    await token.connect(buyer).approve(await payments.getAddress(), 25_000_000n);
    await expect(payments.connect(buyer).purchase(listingId))
      .to.emit(payments, 'PurchaseCompleted')
      .withArgs(
        ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(
          ['uint256', 'address', 'bytes32', 'address'],
          [31337n, await payments.getAddress(), listingId, buyer.address],
        )),
        listingId,
        buyer.address,
        creator.address,
        await token.getAddress(),
        25_000_000n,
        (value: bigint) => value > 0n,
      );
    expect(await token.balanceOf(creator.address)).to.equal(25_000_000n);
    expect(await token.balanceOf(await payments.getAddress())).to.equal(0n);
  });

  it('rejects duplicate purchases for the same listing and buyer', async () => {
    const { buyer, token, payments, listingId } = await deployFixture();
    await token.connect(buyer).approve(await payments.getAddress(), 50_000_000n);
    await payments.connect(buyer).purchase(listingId);
    await expect(payments.connect(buyer).purchase(listingId)).to.be.revertedWithCustomError(payments, 'AlreadyPurchased');
  });

  it('rejects zero listing identifiers and zero prices', async () => {
    const { creator, payments } = await deployFixture();
    await expect(payments.connect(creator).registerListing(ethers.ZeroHash, 1n))
      .to.be.revertedWithCustomError(payments, 'ZeroListingId');
    await expect(payments.connect(creator).registerListing(ethers.id('zero-price'), 0n))
      .to.be.revertedWithCustomError(payments, 'InvalidAmount');
  });

  it('rejects purchases for unregistered listings', async () => {
    const { buyer, payments } = await deployFixture();
    await expect(payments.connect(buyer).purchase(ethers.id('missing')))
      .to.be.revertedWithCustomError(payments, 'ListingNotFound');
  });

  it('rejects a purchase without sufficient USDC allowance', async () => {
    const { buyer, payments, listingId } = await deployFixture();
    const token = await ethers.getContractAt('TestUSDC', await payments.usdc());
    await expect(payments.connect(buyer).purchase(listingId))
      .to.be.revertedWithCustomError(token, 'ERC20InsufficientAllowance');
  });

  it('rejects a purchase when the buyer balance is below the listing price', async () => {
    const { creator, buyer, token, payments, listingId } = await deployFixture();
    const price = 50_000_001n;
    await payments.connect(creator).updateListingPrice(listingId, price);
    await token.connect(buyer).approve(await payments.getAddress(), price);
    await expect(payments.connect(buyer).purchase(listingId))
      .to.be.revertedWithCustomError(token, 'ERC20InsufficientBalance');
  });

  it('restricts listing management to its creator', async () => {
    const { other, payments, listingId } = await deployFixture();
    await expect(payments.connect(other).setListingActive(listingId, false)).to.be.revertedWithCustomError(payments, 'UnauthorizedCreator');
    await expect(payments.connect(other).updateListingPrice(listingId, 1n)).to.be.revertedWithCustomError(payments, 'UnauthorizedCreator');
  });

  it('allows the creator to update the amount for future buyers', async () => {
    const { creator, payments, listingId } = await deployFixture();
    await expect(payments.connect(creator).updateListingPrice(listingId, 30_000_000n))
      .to.emit(payments, 'ListingPriceUpdated').withArgs(listingId, 30_000_000n);
    expect((await payments.listings(listingId)).price).to.equal(30_000_000n);
  });

  it('rejects purchases for inactive listings', async () => {
    const { creator, buyer, token, payments, listingId } = await deployFixture();
    await payments.connect(creator).setListingActive(listingId, false);
    await token.connect(buyer).approve(await payments.getAddress(), 25_000_000n);
    await expect(payments.connect(buyer).purchase(listingId)).to.be.revertedWithCustomError(payments, 'ListingNotFound');
  });

  it('allows only the owner to pause purchases', async () => {
    const { owner, other, buyer, token, payments, listingId } = await deployFixture();
    await expect(payments.connect(other).pause()).to.be.revertedWithCustomError(payments, 'OwnableUnauthorizedAccount');
    await payments.connect(owner).pause();
    await token.connect(buyer).approve(await payments.getAddress(), 25_000_000n);
    await expect(payments.connect(buyer).purchase(listingId)).to.be.revertedWithCustomError(payments, 'EnforcedPause');
    await payments.connect(owner).unpause();
    await expect(payments.connect(buyer).purchase(listingId)).to.emit(payments, 'PurchaseCompleted');
  });
});

describe('TestUSDC', () => {
  it('is the local six-decimal test token', async () => {
    const Token = await ethers.getContractFactory('TestUSDC');
    const token = await Token.deploy();
    expect(await token.decimals()).to.equal(6);
  });
});