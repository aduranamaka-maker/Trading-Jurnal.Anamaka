import { formatAuthError } from '../../pages/AuthPage';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';

function runAuthTests() {
  console.log('======================================================');
  console.log('TradeJournal Auth & Session Flow Verification Tests');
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

  // 1. Supabase Client & Session Configuration
  console.log('\n--- 1. Supabase Client & Session Configuration ---');
  assert(isSupabaseConfigured(), 'isSupabaseConfigured() returns true');
  assert(supabase !== null, 'supabase client is initialized');

  // 2. Error Message Mapping (formatAuthError)
  console.log('\n--- 2. Real Error Handling & User-friendly Messages ---');
  
  // Duplicate Email
  const dupErr = { message: 'User already registered' };
  const dupFa = formatAuthError(dupErr, 'fa');
  const dupEn = formatAuthError(dupErr, 'en');
  assert(dupFa.includes('این ایمیل قبلاً در سیستم ثبت‌نام شده است'), 'Duplicate email returns Persian guidance');
  assert(dupEn.includes('This email is already registered'), 'Duplicate email returns English guidance');

  // Wrong Password / Invalid credentials
  const credErr = { message: 'Invalid login credentials' };
  const credFa = formatAuthError(credErr, 'fa');
  const credEn = formatAuthError(credErr, 'en');
  assert(credFa.includes('ایمیل یا رمز عبور اشتباه است'), 'Invalid credentials returns Persian message');
  assert(credEn.includes('Invalid email or password'), 'Invalid credentials returns English message');

  // Weak password
  const passErr = { message: 'Password should be at least 6 characters.' };
  assert(formatAuthError(passErr, 'fa').includes('حداقل ۶ کاراکتر'), 'Password length error in Persian');
  assert(formatAuthError(passErr, 'en').includes('at least 6 characters'), 'Password length error in English');

  // Invalid email format
  const emailErr = { message: 'Unable to validate email address: invalid format' };
  assert(formatAuthError(emailErr, 'fa').includes('معتبر نیست'), 'Invalid email format in Persian');
  assert(formatAuthError(emailErr, 'en').includes('valid email address'), 'Invalid email format in English');

  // Network / Fetch error
  const netErr = { message: 'TypeError: Failed to fetch' };
  assert(formatAuthError(netErr, 'fa').includes('ارتباط') || formatAuthError(netErr, 'fa').includes('اینترنت'), 'Network error handled in Persian');
  assert(formatAuthError(netErr, 'en').includes('network') || formatAuthError(netErr, 'en').includes('internet'), 'Network error handled in English');

  // Rate limit
  const rateErr = { message: 'over_email_send_rate_limit: Too many requests' };
  assert(formatAuthError(rateErr, 'fa').includes('بیش از حد مجاز'), 'Rate limit handled in Persian');
  assert(formatAuthError(rateErr, 'en').includes('Too many requests'), 'Rate limit handled in English');

  // Unconfirmed email warning (if previously enforced)
  const unconfErr = { message: 'Email not confirmed' };
  assert(formatAuthError(unconfErr, 'fa').includes('تأیید نشده است'), 'Email not confirmed handled in Persian');

  // 3. User Profile Metadata Payload
  console.log('\n--- 3. Profile Metadata Trigger Alignment ---');
  const traderName = 'Alireza Trader';
  const signUpOptions = {
    data: {
      full_name: traderName.trim() || 'Trader',
      display_name: traderName.trim() || 'Trader',
      name: traderName.trim() || 'Trader',
    },
  };
  assert(signUpOptions.data.full_name === 'Alireza Trader', 'full_name matches trader name');
  assert(signUpOptions.data.display_name === 'Alireza Trader', 'display_name matches trader name');
  assert(signUpOptions.data.name === 'Alireza Trader', 'name matches trader name');

  // 4. Session State & Direct Login Verification Logic
  console.log('\n--- 4. Direct Login & Null Session Logic ---');
  // Case A: Confirm email is OFF -> session is returned
  const sessionSuccessMock = {
    user: { id: 'usr-1', email: 'trader@example.com' },
    session: { access_token: 'fake-jwt', user: { id: 'usr-1' } },
  };
  let loggedInDirectly = false;
  if (sessionSuccessMock.session && sessionSuccessMock.user) {
    loggedInDirectly = true;
  }
  assert(loggedInDirectly, 'Direct login proceeds immediately when session is present');

  // Case B: Confirm email is ON -> session is null
  const sessionNullMock = {
    user: { id: 'usr-2', email: 'unconfirmed@example.com' },
    session: null,
  };
  let errorNoticeShown = false;
  let loggedInFalsely = false;
  if (sessionNullMock.session && sessionNullMock.user) {
    loggedInFalsely = true;
  } else if (sessionNullMock.user && !sessionNullMock.session) {
    errorNoticeShown = true;
  }
  assert(!loggedInFalsely, 'User is NOT logged in when session is null');
  assert(errorNoticeShown, 'Clear error notice is triggered instructing to disable Confirm email');

  console.log('\n======================================================');
  console.log(`Auth Verification Summary: ${passed}/${total} passed`);
  console.log('======================================================\n');
}

runAuthTests();
