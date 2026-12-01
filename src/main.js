import './styles.css';
import { supabase, configurationError, demoMode } from './client.js';
import { escapeHtml as e, validatePhoto, validateProfile } from './validation.js';

const main = document.querySelector('#main');
let session = null;
let profile = null;
let admin = false;
let authMode = 'login';
let renderVersion = 0;
let toastTimer;
let page = 0;
let previousRoute = '';

const demoSessionKey = 'upaa-demo-session';
const demoSession = { user: { email: 'demo@example.test' } };
const demoProfile = {
  full_name: 'Demo Member', phone: '', city: 'Warsaw', college: 'UP Diliman',
  graduation_year: 2015, photo_path: null, status: 'approved',
};
const demoMembers = [
  { full_name: 'Ana Santos', city: 'Krakow', college: 'UP Diliman', graduation_year: 2014, photo_path: null },
  { full_name: 'Marco Reyes', city: 'Gdansk', college: 'UP Los Banos', graduation_year: 2018, photo_path: null },
];

document.querySelector('#year').textContent = new Date().getFullYear();

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 8000);
}

function notice(message, kind = '') {
  return `<div class="notice ${kind}" role="${kind === 'error' ? 'alert' : 'status'}">${e(message)}</div>`;
}

function formError(form, error) {
  const target = form.querySelector('.form-error');
  target.textContent = error.message || 'The request failed. Please try again.';
  target.focus();
}

function bindForm(selector, handler) {
  const form = main.querySelector(selector);
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    form.querySelector('.form-error').textContent = '';
    try {
      await handler(form, new FormData(form));
    } catch (error) {
      formError(form, error);
    } finally {
      button.disabled = false;
    }
  });
}

function check(result) {
  if (result.error) throw result.error;
  return result.data;
}

function home() {
  return `
    <section class="hero">
      <div class="hero-copy">
        <div class="eyebrow">UP alumni. A world of possibility.</div>
        <h1>Rooted in UP.<br>At home<br>in <em>Poland.</em></h1>
        <p>A new country. A familiar connection. Find your community of University of the Philippines alumni making a life in Poland.</p>
        <div class="hero-actions"><a class="button" href="#account">Become a member <span aria-hidden="true">&#8599;</span></a><a class="text-link" href="#about">Meet your community <span aria-hidden="true">&#8594;</span></a></div>
        <div class="member-note"><div class="mini-dots" aria-hidden="true"><span>UP</span><span>PL</span><span>&#9825;</span></div>A shared beginning. New connections.</div>
      </div>
      <div class="hero-art" role="img" aria-label="Original illustration of a Polish city skyline, connecting our UP roots with life in Poland">
        <div class="art-caption">From the Philippines to Poland</div>
        <div class="floating-label">Different journeys.<strong>One community.</strong></div>
        <svg class="city-art" viewBox="0 0 500 350" aria-hidden="true">
          <circle cx="148" cy="73" r="44" fill="#e5bc66" opacity=".92"/>
          <g fill="none" stroke="#90a78d" stroke-width="1" opacity=".35"><path d="M25 218Q250 135 475 218M0 265Q250 210 500 265M80 320Q250 285 420 320"/><path d="M50 350Q250 30 450 350"/></g>
          <path d="M0 290H500V350H0Z" fill="#1e4c3e"/>
          <g fill="#e6d9bb"><path d="M28 178H84V297H28Z"/><path d="M23 178L56 145L89 178Z" fill="#b46c56"/><path d="M89 212H132V299H89Z" fill="#bcbda0"/><path d="M86 212L110 185L136 212Z" fill="#985046"/><path d="M139 171H197V298H139Z" fill="#d2bc98"/><path d="M134 171L168 136L202 171Z" fill="#9a5147"/><path d="M210 155H249V297H210Z"/><path d="M205 155L229 118L254 155Z" fill="#b46c56"/><path d="M224 118V90H235V118Z" fill="#d2bc98"/><path d="M221 90L229 69L238 90Z" fill="#a16b4b"/><path d="M260 205H310V298H260Z" fill="#b9bea0"/><path d="M255 205L285 176L315 205Z" fill="#a16250"/><path d="M316 161H371V298H316Z"/><path d="M311 161L343 128L376 161Z" fill="#b46c56"/><path d="M382 195H436V298H382Z" fill="#c6b190"/><path d="M377 195L409 162L441 195Z" fill="#985046"/><path d="M448 224H483V298H448Z" fill="#b9bea0"/></g>
          <g fill="#244c3e"><path d="M41 194H50V210H41ZM63 194H72V210H63ZM41 225H50V241H41ZM63 225H72V241H63ZM154 187H163V202H154ZM176 187H185V202H176ZM154 219H163V234H154ZM176 219H185V234H176ZM222 171H237V187H222ZM222 204H237V220H222ZM332 178H342V195H332ZM350 178H360V195H350ZM332 212H342V229H332ZM350 212H360V229H350ZM397 215H406V230H397ZM416 215H425V230H416ZM274 223H285V240H274ZM105 229H115V244H105Z"/><path d="M48 297V269Q56 252 65 269V297ZM161 297V269Q169 252 177 269V297ZM335 297V265Q344 246 353 265V297Z"/></g>
          <path d="M0 300H500" stroke="#e5bc66" stroke-width="2"/><g fill="#54715a"><circle cx="8" cy="268" r="24"/><circle cx="133" cy="275" r="18"/><circle cx="309" cy="275" r="17"/><circle cx="480" cy="270" r="24"/></g>
          <path d="M0 334Q125 310 250 334T500 334" fill="none" stroke="#72917a" opacity=".4"/>
        </svg>
        <div class="art-bottom"><div><strong>Malayo man, magkakasama.</strong><span>Far from home. Never far from each other.</span></div><div class="art-pin" aria-hidden="true">&#10023;</div></div>
      </div>
    </section>
    <div class="values-strip" aria-label="Our values"><span><b>&#10023;</b> Honor and excellence</span><span><b>&#9678;</b> A community without borders</span><span><b>&#9825;</b> A shared UP spirit</span></div>
    <section class="section" id="about">
      <div class="section-heading"><div><div class="eyebrow">Your people, a little closer</div><h2>More than an alumni network.<br>A sense of belonging.</h2></div><p>Whether you have just arrived or have called Poland home for years, there is a place for you here.</p></div>
      <div class="benefit-grid">
        <article class="benefit-card"><span class="card-icon" aria-hidden="true">&#9788;</span><h3>Find familiar connections</h3><p>Reconnect through shared UP experiences and meet fellow alumni across Poland, from different campuses and generations.</p></article>
        <article class="benefit-card"><span class="card-icon" aria-hidden="true">&#8599;</span><h3>Navigate life together</h3><p>Exchange experiences, build friendships, and find people who understand what it means to make a home somewhere new.</p></article>
        <article class="benefit-card"><span class="card-icon" aria-hidden="true">&#10023;</span><h3>Keep the UP spirit alive</h3><p>Carry our shared values of honor, excellence, and service into the communities we are part of today.</p></article>
      </div>
    </section>
    <section class="how-section" id="how-it-works"><div class="section how-inner">
      <div><div class="eyebrow">A simple way to belong</div><h2>Your next chapter<br>starts here.</h2><p>Membership is for UP alumni currently residing in Poland. Every application is reviewed to keep our community welcoming and trusted.</p><a class="text-link" href="#account">Start your application <span aria-hidden="true">&#8594;</span></a></div>
      <ol class="steps"><li><span class="step-number">01</span><div><h3>Create your account</h3><p>Register with your email and verify it. Your account is your secure space to manage your details.</p></div></li><li><span class="step-number">02</span><div><h3>Tell us a little about yourself</h3><p>Add your name, UP background, city, contact number, and an optional photo. Choose what to share in the directory.</p></div></li><li><span class="step-number">03</span><div><h3>Get approved. Get connected.</h3><p>An administrator reviews your application. Once approved, you can explore the private member directory.</p></div></li></ol>
    </div></section>
    <section class="join-banner"><div><div class="eyebrow">One UP. Wherever we are.</div><h2>Make yourself at home.</h2><p>Your UP journey does not end at graduation. Let us write the next part together.</p></div><a class="button button-cream" href="#account">Join UPAA Poland <span aria-hidden="true">&#8599;</span></a></section>`;
}

function authPage() {
  if (demoMode) {
    return `<section class="page narrow"><div class="eyebrow">Welcome to the community</div><h1>Good to see you.</h1>
      <p class="page-intro">Explore the member experience without an account.</p>
      ${notice('Trial mode: no real account is created. All member details are fictional.')}
      <div class="panel"><form id="demo-login-form"><div class="form-error" role="alert" tabindex="-1"></div>
        <button class="button" type="submit">Log in <span aria-hidden="true">&#8594;</span></button>
      </form></div></section>`;
  }
  const signup = authMode === 'signup';
  return `<section class="page narrow"><div class="eyebrow">Welcome to the community</div><h1>${signup ? 'Your story belongs here.' : 'Good to see you.'}</h1><p class="page-intro">Create an account to apply, or log in to manage your membership.</p>
    ${configurationError ? notice(configurationError) : ''}
    <div class="panel"><div class="tabs" role="tablist" aria-label="Account options"><button class="tab" id="login-tab" role="tab" aria-selected="${!signup}" aria-controls="auth-form">Log in</button><button class="tab" id="signup-tab" role="tab" aria-selected="${signup}" aria-controls="auth-form">Create account</button></div>
    <form id="auth-form" aria-labelledby="${signup ? 'signup-tab' : 'login-tab'}">
      ${signup ? '<label class="field">Full name<input name="full_name" autocomplete="name" required minlength="2" maxlength="120"></label>' : ''}
      <label class="field">Email address<input name="email" type="email" autocomplete="email" required maxlength="254"></label>
      <label class="field">Password<input name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" required ${signup ? 'minlength="12"' : ''} maxlength="128">${signup ? '<small>Use at least 12 characters. A unique passphrase works well.</small>' : ''}</label>
      ${signup ? '<label class="check"><input type="checkbox" name="privacy" required><span>I have read the <a href="#privacy" target="_blank" rel="noopener">privacy notice (opens in a new tab)</a> and agree to the processing needed to create my membership account. Registration does not mean automatic approval.</span></label>' : ''}
      <div class="form-error" role="alert" tabindex="-1"></div>
      <button class="button" type="submit" ${configurationError ? 'disabled' : ''}>${signup ? 'Create my account' : 'Log in'} <span aria-hidden="true">&#8594;</span></button>
    </form>${!signup ? '<p class="help" style="margin-top:20px"><a class="text-link" href="#reset">Forgot your password?</a></p>' : ''}
    </div><p class="help" style="margin-top:20px">Your details are private. Only approved members can access the directory, and being listed is your choice.</p></section>`;
}

function accountBar() {
  return `<div class="account-bar"><span>${e(session.user.email)}</span><div>${admin ? '<a class="button button-small button-light" href="#admin">Manage members</a>' : ''}<button id="signout" class="button button-small button-light">Log out</button></div></div>`;
}

async function avatar(member) {
  if (member.photo_path) {
    const { signedUrl } = check(await supabase.storage.from('upaa-member-photos').createSignedUrl(member.photo_path, 60));
    return `<img class="profile-photo" src="${e(signedUrl)}" alt="${e(member.full_name)}" loading="lazy" referrerpolicy="no-referrer">`;
  }
  const initials = member.full_name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
  return `<span class="profile-photo initials" aria-label="No photo provided">${e(initials)}</span>`;
}

async function profilePage() {
  if (!profile) throw new Error('Your membership profile could not be found. Please contact the site administrator.');
  if (demoMode) {
    return `<section class="page"><div class="eyebrow">Your membership</div><h1>A little about you.</h1>${accountBar()}
      ${notice('Trial mode: this is a fictional, read-only profile. No real account has been created.')}
      <a class="text-link" href="#directory">Explore the member directory &#8594;</a>
      <div class="panel"><div class="account-bar"><h2>Member profile</h2><span class="status status-approved">approved</span></div>
        <div class="photo-row">${await avatar(profile)}<span>Demo member</span></div>
        <p><strong>Full name:</strong> ${e(profile.full_name)}<br><strong>City:</strong> ${e(profile.city)}, Poland<br>
        <strong>UP campus &amp; college:</strong> ${e(profile.college)}<br><strong>Graduation year:</strong> ${e(profile.graduation_year)}</p>
      </div></section>`;
  }
  const messages = {
    draft: 'Complete your profile below to submit your membership application.',
    pending: 'Your application is awaiting administrator review. You can update your details while you wait. Directory access starts after approval.',
    approved: 'Welcome to the community! You can now browse the private member directory.',
    rejected: 'Your application was not approved. Review the administrator note below, update your details, and resubmit if appropriate.',
  };
  return `<section class="page"><div class="eyebrow">Your membership</div><h1>A little about you.</h1>${accountBar()}
    ${notice(messages[profile.status], profile.status === 'approved' ? 'success' : '')}
    ${profile.review_note ? notice(`Administrator note: ${profile.review_note}`) : ''}
    ${profile.status === 'approved' ? '<a class="text-link" href="#directory">Explore the member directory &#8594;</a>' : ''}
    <div class="panel"><div class="account-bar"><h2>Member profile</h2><span class="status status-${e(profile.status)}">${e(profile.status)}</span></div>
    <form id="profile-form">
      <div class="photo-row">${await avatar(profile)}<label class="field">Profile photo (optional)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"><small>JPEG, PNG, or WebP. Maximum 2 MB. Photos are stored privately.</small></label></div>
      <div class="form-grid">
        <label class="field">Full name<input name="full_name" value="${e(profile.full_name)}" autocomplete="name" required minlength="2" maxlength="120"></label>
        <label class="field">Contact number<input name="phone" type="tel" value="${e(profile.phone)}" placeholder="+48 123 456 789" autocomplete="tel" required maxlength="25"></label>
        <label class="field">City in Poland<input name="city" value="${e(profile.city)}" autocomplete="address-level2" placeholder="e.g. Warsaw" required maxlength="100"></label>
        <label class="field">UP campus &amp; college<input name="college" value="${e(profile.college)}" placeholder="e.g. UP Diliman, College of Engineering" required maxlength="150"></label>
        <label class="field">Graduation year<input name="graduation_year" type="number" value="${e(profile.graduation_year)}" min="1908" max="${new Date().getFullYear()}" required></label>
      </div>
      <label class="check"><input type="checkbox" name="privacy_accepted" required ${profile.privacy_accepted_at ? 'checked' : ''}><span>I have read the <a href="#privacy" target="_blank" rel="noopener">privacy notice (opens in a new tab)</a> and agree to the processing of my application and membership details. I confirm I am a UP alum currently residing in Poland.</span></label>
      <label class="check"><input type="checkbox" name="directory_consent" ${profile.directory_consent ? 'checked' : ''}><span>After approval, include my name, city, UP background, graduation year, and photo in the private member directory. This is optional and I can withdraw it here at any time.</span></label>
      <label class="check"><input type="checkbox" name="share_phone" ${profile.share_phone ? 'checked' : ''}><span>Also share my contact number with approved members when I am listed. Otherwise, only I and administrators can see it.</span></label>
      <div class="form-error" role="alert" tabindex="-1"></div>
      <div class="profile-actions"><button type="submit" class="button">${profile.status === 'approved' || profile.status === 'pending' ? 'Save profile' : 'Submit for review'} &#8594;</button><a class="text-link" href="#password">Change password</a></div>
    </form></div></section>`;
}

function lockedDirectory() {
  if (demoMode) return `<section class="page narrow"><div class="eyebrow">A trusted community</div><h1>Connections start with trust.</h1><p class="page-intro">Explore a sample member directory.</p>${notice('Trial mode: log in to see fictional members. No account is needed.')}<a class="button" href="#account">Log in &#8594;</a></section>`;
  return `<section class="page narrow"><div class="eyebrow">A trusted community</div><h1>Connections start with trust.</h1><p class="page-intro">The directory is private and available only to approved UPAA Poland members. Members choose whether to appear and whether to share their contact number.</p>${configurationError ? notice(configurationError) : notice(session ? 'Your membership must be approved before you can access the directory.' : 'Please log in or create an account to apply for membership.')}<a class="button" href="#account">${session ? 'View my application' : 'Join / Log in'} &#8594;</a></section>`;
}

function pagination(count) {
  return `<div class="profile-actions"><button class="button button-small button-light" id="previous-page" ${page === 0 ? 'disabled' : ''}>Previous</button><span class="help">Page ${page + 1}</span><button class="button button-small button-light" id="next-page" ${count < 24 ? 'disabled' : ''}>Next</button></div>`;
}

async function directoryPage() {
  if (!session || profile?.status !== 'approved') return lockedDirectory();
  const members = demoMode ? demoMembers : check(await supabase.rpc('upaa_member_directory', { p_limit: 24, p_offset: page * 24 }));
  const cards = await Promise.all(members.map(async (member) => `<article class="member-card">${await avatar(member)}<h2>${e(member.full_name)}</h2><p>${e(member.city)}, Poland</p><p>${e(member.college)} &middot; ${e(member.graduation_year)}</p>${member.phone ? `<p>Contact: ${e(member.phone)}</p>` : ''}</article>`));
  return `<section class="page"><div class="eyebrow">Your people in Poland</div><h1>A familiar connection.</h1>${accountBar()}${demoMode ? notice('Trial mode: these two members are fictional.') : ''}<p class="page-intro">${demoMode ? 'Explore a sample of the member directory.' : "Meet fellow UP alumni who have chosen to be listed. Please respect members' privacy: do not copy, distribute, or use these details for marketing."}</p><div class="directory-grid">${cards.join('')}</div>${!members.length ? notice('No members are listed on this page yet. Directory listing is always optional.') : ''}${pagination(members.length)}</section>`;
}

async function adminPage() {
  if (!admin) return `<section class="page narrow"><h1>Administrators only.</h1>${notice('You do not have permission to manage membership applications.')}<a class="button" href="#account">My account</a></section>`;
  const members = check(await supabase.from('upaa_profiles').select('id, full_name, phone, city, college, graduation_year, status, submitted_at, photo_path, review_note').neq('status', 'draft').order('submitted_at').order('id').range(page * 24, page * 24 + 23));
  const cards = await Promise.all(members.map(async (member) => `<article class="review-card"><div class="review-heading">${await avatar(member)}<div><h2>${e(member.full_name)}</h2><span class="status status-${e(member.status)}">${e(member.status)}</span></div></div><p>${e(member.city)}, Poland &middot; ${e(member.college)} &middot; ${e(member.graduation_year)}</p><p>Contact: ${e(member.phone)} &middot; Submitted: ${e(new Date(member.submitted_at).toLocaleDateString('en-GB'))}</p>
    <form class="review-form" data-id="${e(member.id)}"><label class="field">Administrator note ${member.status === 'approved' ? '(required when revoking)' : '(required when declining)'}<textarea name="note" rows="2" maxlength="1000">${e(member.review_note)}</textarea></label><div class="form-error" role="alert" tabindex="-1"></div><div class="review-actions">${member.status !== 'approved' ? '<button class="button button-small" type="submit" data-decision="approved">Approve membership</button>' : ''}<button class="button button-small button-light" type="submit" data-decision="rejected">${member.status === 'approved' ? 'Revoke membership' : 'Decline application'}</button></div></form></article>`));
  return `<section class="page"><div class="eyebrow">Administrator workspace</div><h1>Grow a trusted community.</h1>${accountBar()}<p class="page-intro">Review UP affiliation and residence in Poland before approving. Revoking approval immediately blocks future directory requests. Previously issued photo links expire within 60 seconds.</p><div class="panel">${cards.join('') || '<p>No applications on this page.</p>'}</div>${pagination(members.length)}</section>`;
}

function passwordPage(reset) {
  if (demoMode) return `<section class="page narrow"><h1>Trial mode</h1>${notice('Password management is unavailable in the trial. No account or password is needed.')}<a class="button" href="#account">Back to membership</a></section>`;
  return `<section class="page narrow"><div class="eyebrow">Account security</div><h1>${reset ? 'Let us get you back in.' : 'A fresh password.'}</h1>${configurationError ? notice(configurationError) : ''}${!reset && !session ? notice('Open the link in your password reset email first, or log in to change your password.') : ''}
    <div class="panel"><form id="password-form">${reset ? '<label class="field">Email address<input name="email" type="email" autocomplete="email" required></label>' : '<label class="field">New password<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required><small>Use at least 12 characters and a password you do not use elsewhere.</small></label>'}<div class="form-error" role="alert" tabindex="-1"></div><button class="button" type="submit" ${configurationError || (!reset && !session) ? 'disabled' : ''}>${reset ? 'Send reset link' : 'Update password'}</button></form></div><p class="help" style="margin-top:20px"><a href="#account">Back to my account</a></p></section>`;
}

function privacyPage() {
  return `<section class="page narrow privacy"><div class="eyebrow">Privacy comes first</div><h1>Your details. Your choice.</h1><p class="page-intro">This notice explains how this UPAA Poland membership website is designed to handle your information.</p>
    ${demoMode ? notice('Trial mode uses fictional profiles and does not create an account or send membership data to Supabase. A trial session is kept in this browser tab until you log out or close it.') : ''}
    <h2>Before registration opens</h2><p>The operator must identify the legal data controller, publish a monitored privacy-contact address, confirm its lawful basis and retention schedule, and complete its Supabase hosting and data-processing arrangements. Registration should remain closed until these details are finalized. The current notice is an implementation summary, not a declaration of GDPR compliance.</p>
    <h2>What is collected and why</h2><p>Your email and account credentials are managed by Supabase Authentication. Your name, contact number, Polish city, UP campus and college, graduation year, and optional photo support membership review, account administration, and keeping the alumni register current. Passwords are never stored in the website source or member profiles.</p>
    <h2>Who can see your information</h2><p>You and designated administrators can access your application. Only approved members can access the directory. You are listed only if you opt in, and your phone number is included only with a separate opt-in. Your email is not included in the directory. Member photos are in private storage and use short-lived access links.</p>
    <h2>Your choices and rights</h2><p>You can edit your profile and withdraw directory or contact-number sharing through My account. Withdrawal stops future directory disclosure but cannot erase information another member has already seen. You may request access, correction, export, or deletion of your account and personal data from the membership administrator. A verified privacy-contact address must be published before launch. EU residents may also contact their data protection authority, including Poland's UODO.</p>
    <h2>Storage, sessions, and retention</h2><p>The frontend is hosted on GitHub Pages; membership information and uploaded photos are stored in the configured Supabase project, not in the public GitHub repository. Hosting providers process connection data under their own privacy policies. This site stores the signed-in session in your browser's local storage and does not add advertising or analytics trackers. Use Log out on shared devices. The administrator must publish a retention period and arrange deletion of expired, rejected, and withdrawn applications and any associated files.</p>
    <h2>Community expectations</h2><p>Directory information is for personal alumni connections, not scraping, bulk messaging, redistribution, or unsolicited marketing. Administrator access is limited to people explicitly authorized by the operator.</p><a class="button button-light" href="#account">Back to membership</a></section>`;
}

async function render() {
  const version = ++renderVersion;
  const route = location.hash.slice(1) || 'home';
  if (route !== previousRoute) page = 0;
  previousRoute = route;
  if (['about', 'how-it-works', 'home'].includes(route)) {
    main.innerHTML = home();
    document.title = 'UPAA Poland | Rooted in UP. At home in Poland.';
    if (route !== 'home') requestAnimationFrame(() => document.getElementById(route)?.scrollIntoView());
    else window.scrollTo(0, 0);
    return;
  }
  main.innerHTML = '<div class="loading" role="status">Getting things ready...</div>';
  try {
    if (session && demoMode) {
      profile = demoProfile;
      admin = false;
    } else if (session && supabase && !['privacy', 'reset', 'password'].includes(route)) {
      check(await supabase.rpc('upaa_ensure_profile'));
      const [profileResult, adminResult] = await Promise.all([
        supabase.from('upaa_profiles').select('*').eq('id', session.user.id).single(),
        supabase.rpc('upaa_is_admin'),
      ]);
      if (version !== renderVersion) return;
      profile = check(profileResult);
      admin = check(adminResult);
    } else {
      profile = null;
      admin = false;
    }
    const views = {
      account: () => session ? profilePage() : authPage(),
      directory: directoryPage,
      admin: adminPage,
      privacy: privacyPage,
      reset: () => passwordPage(true),
      password: () => passwordPage(false),
    };
    const content = await (views[route] || views.account)();
    if (version !== renderVersion) return;
    main.innerHTML = content;
    document.title = `${({ account: 'My membership', directory: 'Member directory', admin: 'Manage members', privacy: 'Privacy', reset: 'Reset password', password: 'Change password' })[route] || 'Membership'} | UPAA Poland`;
    bindEvents();
    window.scrollTo(0, 0);
  } catch (error) {
    if (version !== renderVersion) return;
    main.innerHTML = `<section class="page narrow"><h1>Something needs attention.</h1>${notice(error.message || 'Unable to load this page. Please try again.', 'error')}<a class="button" href="#home">Back to home</a>${session ? '<button class="button button-light" id="signout">Log out</button>' : ''}</section>`;
    bindSignout();
  }
}

function bindSignout() {
  main.querySelector('#signout')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    const { error } = demoMode ? { error: null } : await supabase.auth.signOut();
    if (error) {
      event.target.disabled = false;
      toast(`Log out failed: ${error.message}`);
      return;
    }
    session = null;
    if (demoMode) sessionStorage.removeItem(demoSessionKey);
    profile = null;
    admin = false;
    updateAccountLink();
    if (location.hash === '#account') await render();
    else location.hash = '#account';
  });
}

function updateAccountLink() {
  document.querySelector('#account-link').textContent = session ? 'My account ↗' : 'Join / Log in ↗';
}

function bindEvents() {
  bindSignout();
  bindForm('#demo-login-form', async () => {
    sessionStorage.setItem(demoSessionKey, 'true');
    session = demoSession;
    updateAccountLink();
    await render();
  });
  for (const mode of ['login', 'signup']) {
    main.querySelector(`#${mode}-tab`)?.addEventListener('click', () => { authMode = mode; render(); });
  }
  for (const [id, delta] of [['previous-page', -1], ['next-page', 1]]) {
    main.querySelector(`#${id}`)?.addEventListener('click', () => { page += delta; render(); });
  }
  bindForm('#auth-form', async (form, data) => {
    if (!supabase) throw new Error(configurationError);
    if (authMode === 'signup') {
      const result = check(await supabase.auth.signUp({
        email: data.get('email').trim(),
        password: data.get('password'),
        options: { data: { full_name: data.get('full_name').trim(), app: 'upaa-poland' }, emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}#account` },
      }));
      if (result.session) {
        session = result.session;
        updateAccountLink();
        await render();
      } else {
        form.reset();
        form.insertAdjacentHTML('beforebegin', notice('Check your email for a verification link, then return here to log in and complete your application. If you already have an account, log in or reset your password.', 'success'));
      }
    } else {
      const result = check(await supabase.auth.signInWithPassword({ email: data.get('email').trim(), password: data.get('password') }));
      session = result.session;
      updateAccountLink();
      await render();
    }
  });
  bindForm('#profile-form', async (form, data) => {
    const input = {
      full_name: data.get('full_name'), phone: data.get('phone'), city: data.get('city'),
      college: data.get('college'), graduation_year: data.get('graduation_year'),
      privacy_accepted: data.has('privacy_accepted'),
    };
    validateProfile(input);
    let photoPath = profile.photo_path;
    const file = data.get('photo');
    let uploadedPath = null;
    if (file?.size) {
      const extension = await validatePhoto(file);
      uploadedPath = `${session.user.id}/${crypto.randomUUID()}.${extension}`;
      check(await supabase.storage.from('upaa-member-photos').upload(uploadedPath, file, { contentType: file.type, upsert: false }));
      photoPath = uploadedPath;
    }
    const result = await supabase.rpc('upaa_save_application', {
      p_full_name: input.full_name.trim(), p_phone: input.phone.trim(), p_city: input.city.trim(),
      p_college: input.college.trim(), p_graduation_year: Number(input.graduation_year),
      p_photo_path: photoPath, p_directory_consent: data.has('directory_consent'),
      p_share_phone: data.has('share_phone'), p_privacy_accepted: input.privacy_accepted,
    });
    if (result.error) {
      if (uploadedPath) throw new Error(`${result.error.message} Your photo was uploaded; reload your profile before retrying. An administrator can remove any unused upload.`);
      throw result.error;
    }
    const oldPhoto = profile.photo_path;
    const savedStatus = result.data;
    if (uploadedPath && oldPhoto) {
      const cleanup = await supabase.storage.from('upaa-member-photos').remove([oldPhoto]);
      if (cleanup.error) toast(`Profile saved, but the previous photo could not be removed: ${cleanup.error.message}. Please ask the administrator to remove it.`);
      else toast(savedStatus === 'approved' ? 'Your profile has been updated.' : 'Your application is saved and awaiting review.');
    } else toast(savedStatus === 'approved' ? 'Your profile has been updated.' : 'Your application is saved and awaiting review.');
    await render();
  });
  bindForm('#password-form', async (form, data) => {
    if (!supabase) throw new Error(configurationError);
    if (location.hash === '#reset') {
      check(await supabase.auth.resetPasswordForEmail(data.get('email').trim(), { redirectTo: `${location.origin}${import.meta.env.BASE_URL}#password` }));
      form.insertAdjacentHTML('beforebegin', notice('If an account exists for that email, a password-reset link will be sent. Check your inbox and spam folder.', 'success'));
      form.reset();
    } else {
      check(await supabase.auth.updateUser({ password: data.get('password') }));
      toast('Your password has been updated.');
      location.hash = '#account';
    }
  });
  main.querySelectorAll('.review-form').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const decision = event.submitter?.dataset.decision;
      const note = new FormData(form).get('note').trim();
      if (!decision) return;
      if (decision === 'rejected' && !note) {
        formError(form, new Error('Please explain the decision so the applicant knows what to do next.'));
        return;
      }
      if (!window.confirm(`${decision === 'approved' ? 'Approve' : 'Decline or revoke'} this membership?`)) return;
      const buttons = form.querySelectorAll('button');
      buttons.forEach((button) => { button.disabled = true; });
      try {
        check(await supabase.rpc('upaa_review_application', { p_member_id: form.dataset.id, p_status: decision, p_note: note }));
        toast('Membership decision saved.');
        await render();
      } catch (error) {
        formError(form, error);
      } finally {
        buttons.forEach((button) => { button.disabled = false; });
      }
    });
  });
}

window.addEventListener('hashchange', () => {
  render();
  main.focus({ preventScroll: true });
});

async function start() {
  if (demoMode) {
    session = sessionStorage.getItem(demoSessionKey) === 'true' ? demoSession : null;
  } else if (supabase) {
    const result = await supabase.auth.getSession();
    if (result.error) {
      main.innerHTML = `<section class="page narrow"><h1>Unable to start your session.</h1>${notice(result.error.message, 'error')}<a href="#home" class="button">Back to home</a></section>`;
      return;
    }
    session = result.data.session;
    supabase.auth.onAuthStateChange((event, nextSession) => {
      session = nextSession;
      updateAccountLink();
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
      setTimeout(() => {
        if (event === 'PASSWORD_RECOVERY') location.hash = '#password';
        else render();
      }, 0);
    });
  }
  updateAccountLink();
  await render();
}

start().catch((error) => {
  main.innerHTML = `<section class="page narrow"><h1>Unable to load the website.</h1>${notice(error.message, 'error')}</section>`;
});
