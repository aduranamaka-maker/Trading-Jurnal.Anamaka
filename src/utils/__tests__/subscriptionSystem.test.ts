import {
  subscriptionService,
  CANONICAL_PLANS,
  DEFAULT_TRX_WALLET,
  ADMIN_EMAILS,
} from '../../services/subscriptionService';
import { SubscriptionPlanId } from '../../types';

async function runSubscriptionTests() {
  console.log('======================================================');
  console.log('TradeJournal Subscription System & TRX Payments Tests');
  console.log('======================================================');

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, msg: string) {
    total++;
    if (condition) {
      console.log(`  ✓ PASS: ${msg}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${msg}`);
      throw new Error(`Assertion failed: ${msg}`);
    }
  }

  // 1. Plan Definitions & Canonical Pricing
  console.log('\n--- 1. Plan Definitions & Canonical Pricing ---');
  const plans = await subscriptionService.getPlans();
  assert(plans.length === 3, 'Exactly 3 subscription plans exist');

  const p1m = plans.find((p) => p.id === '1_month');
  assert(p1m !== undefined, '1-Month plan exists');
  assert(p1m?.priceTrx === 39, '1-Month plan price is exactly 39 TRX');
  assert(p1m?.durationMonths === 1, '1-Month duration is 1 month');

  const p3m = plans.find((p) => p.id === '3_months');
  assert(p3m !== undefined, '3-Months plan exists');
  assert(p3m?.priceTrx === 109, '3-Months plan price is exactly 109 TRX');
  assert(p3m?.durationMonths === 3, '3-Months duration is 3 months');
  assert(p3m?.savingsPercent === 7, '3-Months savings is 7% (~8 TRX)');

  const p1y = plans.find((p) => p.id === '1_year');
  assert(p1y !== undefined, '1-Year plan exists');
  assert(p1y?.priceTrx === 350, '1-Year plan price is exactly 350 TRX');
  assert(p1y?.durationMonths === 12, '1-Year duration is 12 months');
  assert(p1y?.isBestValue === true, '1-Year plan is labeled as Best Value');
  assert(p1y?.savingsPercent === 25, '1-Year plan savings is 25% (~118 TRX)');

  // 2. Receiving Wallet Configuration
  console.log('\n--- 2. TRON Receiving Wallet ---');
  const wallet = await subscriptionService.getReceivingWallet();
  assert(wallet === DEFAULT_TRX_WALLET, `Wallet address matches ${DEFAULT_TRX_WALLET}`);

  // 3. Order Placement & Price Integrity
  console.log('\n--- 3. Order Placement & Price Integrity ---');
  const testUser = { id: 'usr-sub-test-1', email: 'trader1@example.com' };

  const order1m = await subscriptionService.createOrder('1_month', testUser);
  assert(order1m.priceTrx === 39, 'Created 1m order has exactly 39 TRX');
  assert(order1m.walletAddress === DEFAULT_TRX_WALLET, 'Created order records correct receiving wallet');
  assert(order1m.status === 'pending_payment', 'Initial order status is pending_payment');
  assert(order1m.id.startsWith('ORD-'), 'Order ID starts with ORD- prefix');

  const order3m = await subscriptionService.createOrder('3_months', testUser);
  assert(order3m.priceTrx === 109, 'Created 3m order has exactly 109 TRX');

  const order1y = await subscriptionService.createOrder('1_year', testUser);
  assert(order1y.priceTrx === 350, 'Created 1y order has exactly 350 TRX');

  // 4. Persistence Across User Sessions
  console.log('\n--- 4. Order History Persistence ---');
  const userOrders = await subscriptionService.getUserOrders(testUser.id);
  assert(userOrders.length >= 3, `Retrieved ${userOrders.length} orders for user`);
  const foundOrder = await subscriptionService.getOrderById(order1y.id, testUser.id);
  assert(foundOrder !== null && foundOrder.id === order1y.id, 'Can look up specific order by ID');

  // 5. TXID Submission & Status Transition
  console.log('\n--- 5. TXID Submission & Duplicate Prevention ---');
  const uniqueTxid = `7f3b8a1c9e4d206f8510a7b4c3e210985a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d_${Date.now()}`;
  const submittedOrder = await subscriptionService.submitTxid(order1y.id, uniqueTxid, testUser.id);
  assert(submittedOrder.status === 'pending_review', 'Status transitioned to pending_review after TXID submission');
  assert(submittedOrder.txid === uniqueTxid, 'TXID correctly attached to order');
  assert(submittedOrder.txidSubmittedAt !== undefined, 'txidSubmittedAt timestamp is set');

  // Attempt duplicate submission on another order with same TXID
  let duplicateRejected = false;
  try {
    await subscriptionService.submitTxid(order3m.id, uniqueTxid, testUser.id);
  } catch (err: any) {
    if (err.message && err.message.includes('قبلاً برای سفارش دیگری')) {
      duplicateRejected = true;
    }
  }
  assert(duplicateRejected, 'Duplicate TXID submission is strictly prevented across orders');

  // 6. Security & Admin Access Control
  console.log('\n--- 6. Security & Admin Access Control ---');
  const normalUser = { id: 'usr-normal-2', email: 'normal.trader@example.com' };
  const adminUser = { id: 'usr-admin-1', email: 'aduranamaka@gmail.com' };

  assert((await subscriptionService.checkIsAdmin(normalUser)) === false, 'Normal user is not admin');
  assert((await subscriptionService.checkIsAdmin(adminUser)) === true, 'aduranamaka@gmail.com is recognized as admin');

  // Normal user attempting admin actions is rejected
  let normalUserBlockedFromAdminList = false;
  try {
    await subscriptionService.getAllOrdersForAdmin(normalUser);
  } catch {
    normalUserBlockedFromAdminList = true;
  }
  assert(normalUserBlockedFromAdminList, 'Normal user is blocked from retrieving all admin orders');

  let normalUserBlockedFromReview = false;
  try {
    await subscriptionService.reviewOrder(order1y.id, 'approve', undefined, normalUser);
  } catch {
    normalUserBlockedFromReview = true;
  }
  assert(normalUserBlockedFromReview, 'Normal user is blocked from approving/rejecting orders');

  // 7. Admin Review Workflow: Approval and Rejection with Reason
  console.log('\n--- 7. Admin Review Workflow ---');
  // Rejection requires reason
  let rejectionWithoutReasonBlocked = false;
  try {
    await subscriptionService.reviewOrder(order1y.id, 'reject', '', adminUser);
  } catch {
    rejectionWithoutReasonBlocked = true;
  }
  assert(rejectionWithoutReasonBlocked, 'Rejection without reason is blocked');

  // Reject order with reason
  const rejectionReasonText = 'هش تراکنش در اکسپلورر TronScan یافت نشد. لطفاً تراکنش معتبر ارسال کنید.';
  const rejectedOrder = await subscriptionService.reviewOrder(
    order1y.id,
    'reject',
    rejectionReasonText,
    adminUser
  );
  assert(rejectedOrder.status === 'rejected', 'Order status changed to rejected');
  assert(rejectedOrder.rejectionReason === rejectionReasonText, 'Rejection reason saved correctly');

  // Approve another order
  const txidForApproval = `11223344556677889900aabbccddeeff0011223344556677889900aabbccddee_${Date.now()}`;
  await subscriptionService.submitTxid(order1m.id, txidForApproval, testUser.id);
  const approvedOrder = await subscriptionService.reviewOrder(
    order1m.id,
    'approve',
    undefined,
    adminUser
  );
  assert(approvedOrder.status === 'approved', 'Order status changed to approved');
  assert(approvedOrder.reviewedAt !== undefined, 'reviewedAt timestamp recorded');

  // 8. User Views Rejection Reason & Status
  console.log('\n--- 8. User Verification of Updated Order ---');
  const userRefetchedOrder = await subscriptionService.getOrderById(order1y.id, testUser.id);
  assert(userRefetchedOrder?.status === 'rejected', 'User sees updated rejected status');
  assert(userRefetchedOrder?.rejectionReason === rejectionReasonText, 'User sees exact rejection reason');

  console.log('\n======================================================');
  console.log(`Subscription System Tests: ${passed}/${total} passed`);
  console.log('======================================================\n');
}

runSubscriptionTests();
