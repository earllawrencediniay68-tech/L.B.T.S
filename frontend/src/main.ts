import './style.css';
import * as api from './api.ts';
import { auth } from './firebase.ts';
import { signIn, signUp, signOut, signInWithGoogle } from './auth.ts';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';

// ==========================================
// STATE & CONSTANTS
// ==========================================

let currentTab = 'dashboard';
let books: api.Book[] = [];
let borrowers: api.Borrower[] = [];
let transactions: api.Transaction[] = [];
let genres: string[] = [];
let currentUser: User | null = null;

// ==========================================
// THEME MANAGEMENT
// ==========================================

function getStoredTheme(): 'dark' | 'light' {
  return (localStorage.getItem('earl-theme') as 'dark' | 'light') || 'dark';
}

function applyTheme(theme: 'dark' | 'light') {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('earl-theme', theme);
}

// Apply saved theme immediately on load
applyTheme(getStoredTheme());

// ==========================================
// INITIALIZATION & AUTH STATE MONITORING
// ==========================================

const appContainer = document.querySelector<HTMLDivElement>('#app')!;

// Listen to auth state transitions
onAuthStateChanged(auth, (user) => {
  currentUser = user;
  
  if (!user) {
    // Show login/registration splash screen
    renderAuthScreen();
  } else {
    // Authenticated - render full application layout
    renderAppLayout(user);
    switchTab('dashboard');
  }
});

// ==========================================
// RENDER: AUTHENTICATION UI
// ==========================================

function renderAuthScreen(mode: 'login' | 'register' = 'login') {
  appContainer.innerHTML = `
    <div class="auth-overlay">
      <div class="auth-container">
        <a href="#" class="auth-logo">
          <span style="font-size: 2.25rem;">📚</span>
          <span class="auth-logo-text">L.B.T.S</span>
        </a>
        
        <div class="auth-tabs">
          <button class="auth-tab-btn ${mode === 'login' ? 'active' : ''}" id="auth-tab-login">Login</button>
          <button class="auth-tab-btn ${mode === 'register' ? 'active' : ''}" id="auth-tab-register">Register</button>
        </div>

        <div class="auth-error-banner" id="auth-error-banner">
          <span>⚠️</span>
          <span id="auth-error-msg"></span>
        </div>

        ${mode === 'login' ? `
          <div class="auth-title">Welcome back</div>
          <div class="auth-subtitle">Sign in to manage your library catalogue</div>
          
          <form class="auth-form" id="login-form">
            <div class="form-group">
              <label class="form-label">Email Address</label>
              <input type="email" class="form-control" name="email" required placeholder="name@example.com">
            </div>
            <div class="form-group">
              <label class="form-label">Password</label>
              <input type="password" class="form-control" name="password" required placeholder="••••••••">
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 0.5rem; padding: 0.75rem;">Sign In</button>
          </form>
        ` : `
          <div class="auth-title">Create your account</div>
          <div class="auth-subtitle">Get started with your personal library tracker</div>
          
          <form class="auth-form" id="register-form">
            <div class="form-group">
              <label class="form-label">Full Name</label>
              <input type="text" class="form-control" name="name" required placeholder="e.g. Jane Doe">
            </div>
            <div class="form-group">
              <label class="form-label">Email Address</label>
              <input type="email" class="form-control" name="email" required placeholder="name@example.com">
            </div>
            <div class="form-group">
              <label class="form-label">Password</label>
              <input type="password" class="form-control" name="password" required minlength="6" placeholder="At least 6 characters">
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 0.5rem; padding: 0.75rem;">Create Account</button>
          </form>
        `}
        
        <div class="auth-divider">or</div>
        <button type="button" class="btn btn-secondary" id="google-signin-btn" style="width: 100%; display: flex; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.75rem;">
          <svg style="width: 18px; height: 18px;" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v3.92h6.69c-.29 1.5-1.14 2.78-2.4 3.62v3.02h3.87c2.26-2.08 3.58-5.14 3.58-8.49z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.97-1.08 7.96-2.91l-3.87-3.02c-1.08.72-2.45 1.16-4.09 1.16-3.15 0-5.81-2.13-6.76-5.01H1.28v3.13C3.26 21.28 7.37 24 12 24z"/>
            <path fill="#FBBC05" d="M5.24 14.22c-.25-.72-.39-1.5-.39-2.31 0-.81.14-1.59.39-2.31V6.48H1.28C.47 8.09 0 9.89 0 11.91s.47 3.82 1.28 5.43l3.96-3.12z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.96 1.19 15.24 0 12 0 7.37 0 3.26 2.72 1.28 6.48l3.96 3.12c.95-2.88 3.61-5.01 6.76-5.01z"/>
          </svg>
          Continue with Google
        </button>
      </div>
    </div>
  `;

  // Attach tabs events
  document.getElementById('auth-tab-login')?.addEventListener('click', () => renderAuthScreen('login'));
  document.getElementById('auth-tab-register')?.addEventListener('click', () => renderAuthScreen('register'));

  // Form submission handling
  const errorBanner = document.getElementById('auth-error-banner')!;
  const errorMsg = document.getElementById('auth-error-msg')!;

  const showAuthError = (msg: string) => {
    errorMsg.textContent = msg;
    errorBanner.style.display = 'flex';
  };

  const loginForm = document.getElementById('login-form') as HTMLFormElement;
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorBanner.style.display = 'none';

      const fd = new FormData(loginForm);
      const email = fd.get('email') as string;
      const password = fd.get('password') as string;

      const submitBtn = loginForm.querySelector('button[type="submit"]') as HTMLButtonElement;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in...';

      try {
        await signIn(email, password);
        showToast('Successfully signed in!');
      } catch (err: any) {
        showAuthError(err.message || 'Failed to authenticate. Please check your credentials.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In';
      }
    });
  }

  const registerForm = document.getElementById('register-form') as HTMLFormElement;
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorBanner.style.display = 'none';

      const fd = new FormData(registerForm);
      const name = fd.get('name') as string;
      const email = fd.get('email') as string;
      const password = fd.get('password') as string;

      const submitBtn = registerForm.querySelector('button[type="submit"]') as HTMLButtonElement;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account...';

      try {
        await signUp(email, name, password);
        showToast('Account registered successfully!');
      } catch (err: any) {
        showAuthError(err.message || 'Registration failed. Try a different email address.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Account';
      }
    });
  }

  const googleBtn = document.getElementById('google-signin-btn') as HTMLButtonElement;
  if (googleBtn) {
    googleBtn.addEventListener('click', async () => {
      errorBanner.style.display = 'none';
      googleBtn.disabled = true;
      const originalText = googleBtn.innerHTML;
      googleBtn.textContent = 'Connecting...';

      try {
        await signInWithGoogle();
        showToast('Successfully signed in with Google!');
      } catch (err: any) {
        showAuthError(err.message || 'Google Sign-In failed.');
        googleBtn.disabled = false;
        googleBtn.innerHTML = originalText;
      }
    });
  }
}

// ==========================================
// RENDER: CORE APPLICATION LAYOUT
// ==========================================

function renderAppLayout(user: User) {
  const displayName = user.displayName || user.email?.split('@')[0] || 'Librarian';
  
  appContainer.innerHTML = `
    <header>
      <div class="nav-container">
        <a href="#" class="logo-area">
          <span class="logo-icon">📚</span>
          <span class="logo-text">L.B.T.S</span>
        </a>
        <nav class="nav-tabs">
          <button class="tab-btn active" data-tab="dashboard">📊 Dashboard</button>
          <button class="tab-btn" data-tab="books">📖 Books</button>
          <button class="tab-btn" data-tab="borrowers">👥 Borrowers</button>
          <button class="tab-btn" data-tab="transactions">🔁 Transactions</button>
          <button class="tab-btn" data-tab="system">👥 System View</button>
        </nav>
        
        <div class="user-profile-badge">
          <span style="font-size: 1rem;">👤</span>
          <span class="user-profile-name" title="${user.email}">${displayName}</span>
          <button class="btn-logout" id="logout-btn" title="Sign Out">Logout ➔</button>
          <div style="position: relative;">
            <button class="settings-trigger" id="settings-btn" title="Settings">⚙️</button>
            <div class="settings-dropdown" id="settings-dropdown">
              <div class="settings-dropdown-title">Appearance</div>
              <div class="theme-toggle-row">
                <span class="theme-toggle-label">
                  <span id="theme-icon">${getStoredTheme() === 'light' ? '☀️' : '🌙'}</span>
                  <span id="theme-label">${getStoredTheme() === 'light' ? 'Light Mode' : 'Dark Mode'}</span>
                </span>
                <label class="toggle-switch">
                  <input type="checkbox" id="theme-toggle" ${getStoredTheme() === 'light' ? 'checked' : ''}>
                  <span class="toggle-slider"></span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
    <main id="main-content">
      <!-- View contents injected dynamically -->
    </main>
  `;

  // Attach tab events
  const tabs = document.querySelectorAll('.tab-btn');
  tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
      const target = e.currentTarget as HTMLButtonElement;
      const tabName = target.getAttribute('data-tab')!;
      switchTab(tabName);
    });
  });

  // Attach logout action
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    try {
      await signOut();
      showToast('Logged out successfully', 'info');
    } catch (err: any) {
      showToast(err.message || 'Logout failed', 'error');
    }
  });

  // Settings dropdown toggle
  const settingsBtn = document.getElementById('settings-btn')!;
  const settingsDropdown = document.getElementById('settings-dropdown')!;
  
  settingsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    settingsDropdown.classList.toggle('open');
  });

  // Close dropdown when clicking outside
  document.addEventListener('click', () => {
    settingsDropdown.classList.remove('open');
  });
  settingsDropdown.addEventListener('click', (e) => e.stopPropagation());

  // Theme toggle
  const themeToggle = document.getElementById('theme-toggle') as HTMLInputElement;
  const themeIcon = document.getElementById('theme-icon')!;
  const themeLabel = document.getElementById('theme-label')!;

  themeToggle.addEventListener('change', () => {
    const newTheme = themeToggle.checked ? 'light' : 'dark';
    applyTheme(newTheme);
    themeIcon.textContent = newTheme === 'light' ? '☀️' : '🌙';
    themeLabel.textContent = newTheme === 'light' ? 'Light Mode' : 'Dark Mode';
    showToast(`Switched to ${newTheme} mode`, 'info');
  });
}

// ==========================================
// NAVIGATION & VIEW CONTROLLER
// ==========================================

async function switchTab(tabName: string) {
  if (!currentUser) return; // Prevent navigation if unauthenticated
  
  currentTab = tabName;
  
  // Update nav active states
  document.querySelectorAll('.tab-btn').forEach(btn => {
    if (btn.getAttribute('data-tab') === tabName) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  const main = document.getElementById('main-content')!;
  main.innerHTML = `<div style="display: flex; justify-content: center; padding: 4rem;"><span class="logo-icon animate-pulse" style="font-size: 3rem;">📚</span></div>`;

  try {
    if (tabName === 'dashboard') {
      await renderDashboard(main);
    } else if (tabName === 'books') {
      await renderBooks(main);
    } else if (tabName === 'borrowers') {
      await renderBorrowers(main);
    } else if (tabName === 'transactions') {
      await renderTransactions(main);
    } else if (tabName === 'system') {
      await renderSystemView(main);
    }
  } catch (err: any) {
    showToast(err.message || 'Error loading view', 'error');
    main.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">⚠️</div>
        <div class="empty-title">Failed to load content</div>
        <div class="empty-subtitle">${err.message || 'Please check your internet connection.'}</div>
        <button class="btn btn-primary" style="margin-top: 1rem;" id="retry-btn">Retry</button>
      </div>
    `;
    document.getElementById('retry-btn')?.addEventListener('click', () => switchTab(tabName));
  }
}

// ==========================================
// TOAST NOTIFICATIONS
// ==========================================

function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
  const root = document.getElementById('toast-root') || (() => {
    const el = document.createElement('div');
    el.id = 'toast-root';
    document.body.appendChild(el);
    return el;
  })();
  
  root.className = 'toast-container';

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
  
  toast.innerHTML = `
    <div class="toast-content">
      <span class="toast-icon">${icon}</span>
      <span class="toast-msg">${message}</span>
    </div>
    <button class="modal-close" style="font-size: 1rem;">&times;</button>
  `;

  root.appendChild(toast);

  toast.querySelector('button')?.addEventListener('click', () => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => toast.remove(), 300);
  });

  setTimeout(() => {
    if (toast.parentElement) {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      setTimeout(() => toast.remove(), 300);
    }
  }, 4000);
}

// ==========================================
// MODAL SYSTEM
// ==========================================

interface ModalConfig {
  title: string;
  body: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: (modal: HTMLDivElement) => Promise<boolean | void> | boolean | void;
}

function openModal(config: ModalConfig) {
  const root = document.getElementById('modal-root') || (() => {
    const el = document.createElement('div');
    el.id = 'modal-root';
    document.body.appendChild(el);
    return el;
  })();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  overlay.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h3 class="modal-title">${config.title}</h3>
        <button class="modal-close" id="modal-close-btn">&times;</button>
      </div>
      <div class="modal-body">
        ${config.body}
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="modal-cancel-btn">${config.cancelText || 'Cancel'}</button>
        <button class="btn btn-primary" id="modal-confirm-btn">${config.confirmText || 'Confirm'}</button>
      </div>
    </div>
  `;

  root.appendChild(overlay);

  const close = () => {
    overlay.style.opacity = '0';
    overlay.remove();
  };

  overlay.querySelector('#modal-close-btn')?.addEventListener('click', close);
  overlay.querySelector('#modal-cancel-btn')?.addEventListener('click', close);
  
  const confirmBtn = overlay.querySelector('#modal-confirm-btn') as HTMLButtonElement;
  confirmBtn.addEventListener('click', async () => {
    if (config.onConfirm) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Processing...';
      try {
        const result = await config.onConfirm(overlay);
        if (result !== false) {
          close();
        }
      } catch (err: any) {
        showToast(err.message || 'Action failed', 'error');
      } finally {
        confirmBtn.disabled = false;
        confirmBtn.textContent = config.confirmText || 'Confirm';
      }
    } else {
      close();
    }
  });

  (overlay.querySelector('input, select, textarea') as HTMLElement | null)?.focus();
}

// ==========================================
// RENDER: DASHBOARD VIEW
// ==========================================

async function renderDashboard(container: HTMLElement) {
  const stats = await api.getStats();

  container.innerHTML = `
    <h2 class="section-header">
      <span>📊 Library Overview</span>
      <button class="btn btn-primary" id="dashboard-borrow-btn">🔁 Fast Borrow</button>
    </h2>

    <div class="stats-grid">
      <div class="card stat-card">
        <div class="stat-icon-wrapper">📚</div>
        <div class="stat-info">
          <span class="stat-val">${stats.totalBooks}</span>
          <span class="stat-lbl">Unique Books</span>
        </div>
      </div>
      <div class="card stat-card">
        <div class="stat-icon-wrapper">👥</div>
        <div class="stat-info">
          <span class="stat-val">${stats.totalBorrowers}</span>
          <span class="stat-lbl">Registered Borrowers</span>
        </div>
      </div>
      <div class="card stat-card">
        <div class="stat-icon-wrapper">🔄</div>
        <div class="stat-info">
          <span class="stat-val">${stats.activeBorrows}</span>
          <span class="stat-lbl">Active Borrows</span>
        </div>
      </div>
      <div class="card stat-card">
        <div class="stat-icon-wrapper">✅</div>
        <div class="stat-info">
          <span class="stat-val">${stats.availableCopies} / ${stats.totalCopies}</span>
          <span class="stat-lbl">Copies Available</span>
        </div>
      </div>
    </div>

    <div class="dashboard-sections">
      <!-- Recent transactions -->
      <div class="card">
        <h3 class="card-title">
          <span>🔁 Recent Transactions</span>
          <a href="#" class="btn btn-secondary btn-icon-only" style="font-size: 0.8rem; text-decoration: none;" id="view-all-tx-btn">➔</a>
        </h3>
        <div class="recent-list">
          ${stats.recentTransactions.length === 0 ? `
            <div style="text-align: center; color: var(--text-muted); padding: 2rem;">No recent transactions.</div>
          ` : stats.recentTransactions.map(tx => {
            const statusClass = tx.status === 'returned' ? 'badge-returned' : tx.status === 'overdue' ? 'badge-overdue' : 'badge-borrowed';
            return `
              <div class="recent-item">
                <div class="recent-main">
                  <span class="recent-book">${tx.book_title}</span>
                  <span class="recent-borrower">Borrowed by ${tx.borrower_name}</span>
                </div>
                <span class="recent-badge ${statusClass}">${tx.status}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Genre breakdown -->
      <div class="card">
        <h3 class="card-title">📖 Books by Genre</h3>
        <div class="genre-chart-container">
          ${stats.genreStats.length === 0 ? `
            <div style="text-align: center; color: var(--text-muted); padding: 2rem;">No book data.</div>
          ` : stats.genreStats.map(stat => {
            const maxVal = Math.max(...stats.genreStats.map(s => s.count));
            const pct = maxVal > 0 ? (stat.count / maxVal) * 100 : 0;
            return `
              <div class="genre-bar-item">
                <div class="genre-bar-info">
                  <span class="genre-bar-label">${stat.genre}</span>
                  <span class="genre-bar-count">${stat.count} ${stat.count === 1 ? 'book' : 'books'}</span>
                </div>
                <div class="genre-bar-outer">
                  <div class="genre-bar-inner" style="width: ${pct}%"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('dashboard-borrow-btn')?.addEventListener('click', () => triggerBorrowFlow());
  document.getElementById('view-all-tx-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    switchTab('transactions');
  });
}

// ==========================================
// RENDER: BOOKS VIEW
// ==========================================

async function renderBooks(container: HTMLElement) {
  const [genresRes, booksRes] = await Promise.all([api.getGenres(), api.getBooks()]);
  genres = genresRes;
  books = booksRes;

  container.innerHTML = `
    <h2 class="section-header">
      <span>📖 Book Catalogue</span>
      <button class="btn btn-primary" id="add-book-btn">➕ Add New Book</button>
    </h2>

    <div class="filter-bar">
      <div class="search-input-wrapper">
        <input type="text" class="form-control" placeholder="Search by title, author, or ISBN..." id="book-search">
      </div>
      <select class="form-control filter-select" id="book-genre-filter">
        <option value="">All Genres</option>
        ${genres.map(g => `<option value="${g}">${g}</option>`).join('')}
      </select>
      <select class="form-control filter-select" id="book-status-filter">
        <option value="">All Availability</option>
        <option value="true">Available Only</option>
      </select>
    </div>

    <div class="books-grid" id="books-grid-container">
      <!-- Book items dynamically rendered -->
    </div>
  `;

  updateBooksGrid();

  const searchInput = document.getElementById('book-search') as HTMLInputElement;
  const genreFilter = document.getElementById('book-genre-filter') as HTMLSelectElement;
  const statusFilter = document.getElementById('book-status-filter') as HTMLSelectElement;

  const triggerFilter = async () => {
    books = await api.getBooks({
      search: searchInput.value,
      genre: genreFilter.value,
      available: statusFilter.value
    });
    updateBooksGrid();
  };

  searchInput.addEventListener('input', debounce(triggerFilter, 300));
  genreFilter.addEventListener('change', triggerFilter);
  statusFilter.addEventListener('change', triggerFilter);

  document.getElementById('add-book-btn')?.addEventListener('click', () => triggerAddBookModal());
}

function updateBooksGrid() {
  const container = document.getElementById('books-grid-container')!;
  if (books.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📖</div>
        <div class="empty-title">No books found</div>
        <div class="empty-subtitle">Your library is currently empty. Start by adding a book or seed the library with popular classics!</div>
        <button class="btn btn-primary" style="margin-top: 1.5rem;" id="seed-books-btn">📚 Seed Popular Books</button>
      </div>
    `;

    document.getElementById('seed-books-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('seed-books-btn') as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = 'Seeding database...';

      try {
        await api.seedBooks();
        showToast('Successfully seeded popular books and borrowers!');
        
        // Refresh and render the books grid
        books = await api.getBooks();
        updateBooksGrid();
      } catch (err: any) {
        showToast(err.message || 'Failed to seed library database', 'error');
        btn.disabled = false;
        btn.textContent = 'Seed Popular Books';
      }
    });
    return;
  }

  container.innerHTML = books.map(book => {
    const canBorrow = book.available_copies > 0;
    return `
      <div class="card book-card" data-id="${book.id}">
        <div class="book-cover-placeholder">
          ${book.cover_url ? `<img src="${book.cover_url}" alt="${book.title}" style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;">` : ''}
          ${book.genre ? `<span class="book-genre-tag">${book.genre}</span>` : ''}
        </div>
        <div class="book-info">
          <div class="book-title-text" title="${book.title}">${book.title}</div>
          <div class="book-author-text">${book.author}</div>
          <p class="book-desc">${book.description || 'No description available for this book.'}</p>
          <div class="book-meta">
            <span class="book-stock">Copies: <span class="${canBorrow ? 'available' : ''}">${book.available_copies}</span> / ${book.total_copies}</span>
            <span style="color: var(--text-muted);">${book.published_year || 'Unknown Year'}</span>
          </div>
        </div>
        <div class="book-actions">
          <button class="btn btn-secondary btn-icon-only edit-book-trigger" title="Edit details">✏️</button>
          <button class="btn btn-danger btn-icon-only delete-book-trigger" title="Delete book">🗑️</button>
          <button class="btn btn-primary borrow-book-trigger" ${canBorrow ? '' : 'disabled'}>
            ${canBorrow ? 'Borrow' : 'Out of Stock'}
          </button>
        </div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.edit-book-trigger').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const card = (e.currentTarget as HTMLElement).closest('.book-card')!;
      const bookId = card.getAttribute('data-id')!;
      triggerEditBookModal(bookId);
    });
  });

  container.querySelectorAll('.delete-book-trigger').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const card = (e.currentTarget as HTMLElement).closest('.book-card')!;
      const bookId = card.getAttribute('data-id')!;
      triggerDeleteBookModal(bookId);
    });
  });

  container.querySelectorAll('.borrow-book-trigger').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const card = (e.currentTarget as HTMLElement).closest('.book-card')!;
      const bookId = card.getAttribute('data-id')!;
      triggerBorrowFlow(bookId);
    });
  });
}

function triggerAddBookModal() {
  openModal({
    title: '➕ Add New Book',
    body: `
      <form id="add-book-form">
        <div class="form-group">
          <label class="form-label">Book Title *</label>
          <input type="text" class="form-control" name="title" required placeholder="e.g. The Lord of the Rings">
        </div>
        <div class="form-group">
          <label class="form-label">Author *</label>
          <input type="text" class="form-control" name="author" required placeholder="e.g. J.R.R. Tolkien">
        </div>
        <div class="form-group">
          <label class="form-label">ISBN</label>
          <input type="text" class="form-control" name="isbn" placeholder="e.g. 978-0261103252">
        </div>
        <div class="form-group">
          <label class="form-label">Genre</label>
          <input type="text" class="form-control" name="genre" placeholder="e.g. Fantasy">
        </div>
        <div class="form-group">
          <label class="form-label">Total Copies</label>
          <input type="number" class="form-control" name="total_copies" min="1" value="1">
        </div>
        <div class="form-group">
          <label class="form-label">Published Year</label>
          <input type="number" class="form-control" name="published_year" placeholder="e.g. 1954">
        </div>
        <div class="form-group">
          <label class="form-label">Cover Image</label>
          <div class="cover-upload-zone" id="add-cover-zone">
            <input type="file" accept="image/*" id="add-cover-file">
            <span class="cover-upload-icon">🖼️</span>
            <span class="cover-upload-text">Click to upload a cover image</span>
            <span class="cover-upload-hint">JPG, PNG, or WebP • Max 2MB</span>
          </div>
          <input type="hidden" name="cover_url" id="add-cover-data">
        </div>
        <div class="form-group">
          <label class="form-label">Description</label>
          <textarea class="form-control" name="description" rows="3" placeholder="Enter brief synopsis..."></textarea>
        </div>
      </form>
    `,
    confirmText: 'Save Book',
    onConfirm: async (overlay) => {
      const form = overlay.querySelector('form')!;
      if (!form.reportValidity()) return false;

      const fd = new FormData(form);
      const coverData = (document.getElementById('add-cover-data') as HTMLInputElement)?.value;
      const data: Partial<api.Book> = {
        title: fd.get('title') as string,
        author: fd.get('author') as string,
        isbn: (fd.get('isbn') as string) || null,
        genre: (fd.get('genre') as string) || null,
        total_copies: parseInt(fd.get('total_copies') as string) || 1,
        published_year: fd.get('published_year') ? parseInt(fd.get('published_year') as string) : null,
        cover_url: coverData || null,
        description: (fd.get('description') as string) || null,
      };

      await api.createBook(data);
      showToast(`Successfully added "${data.title}"!`);
      switchTab('books');
    }
  });

  // Attach image upload handler for Add Book modal
  setupCoverUpload('add-cover-file', 'add-cover-zone', 'add-cover-data');
}

function triggerEditBookModal(bookId: string) {
  const book = books.find(b => b.id === bookId);
  if (!book) return;

  openModal({
    title: '✏️ Edit Book Details',
    body: `
      <form id="edit-book-form">
        <div class="form-group">
          <label class="form-label">Book Title *</label>
          <input type="text" class="form-control" name="title" value="${book.title}" required>
        </div>
        <div class="form-group">
          <label class="form-label">Author *</label>
          <input type="text" class="form-control" name="author" value="${book.author}" required>
        </div>
        <div class="form-group">
          <label class="form-label">ISBN</label>
          <input type="text" class="form-control" name="isbn" value="${book.isbn || ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Genre</label>
          <input type="text" class="form-control" name="genre" value="${book.genre || ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Total Copies</label>
          <input type="number" class="form-control" name="total_copies" min="${book.total_copies - book.available_copies}" value="${book.total_copies}">
        </div>
        <div class="form-group">
          <label class="form-label">Published Year</label>
          <input type="number" class="form-control" name="published_year" value="${book.published_year || ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Cover Image</label>
          <div class="cover-upload-zone ${book.cover_url ? 'has-preview' : ''}" id="edit-cover-zone">
            <input type="file" accept="image/*" id="edit-cover-file">
            ${book.cover_url ? `
              <img src="${book.cover_url}" class="cover-preview-img" alt="Current cover">
              <button type="button" class="cover-upload-remove" id="edit-cover-remove">Remove</button>
            ` : `
              <span class="cover-upload-icon">🖼️</span>
              <span class="cover-upload-text">Click to upload a cover image</span>
              <span class="cover-upload-hint">JPG, PNG, or WebP • Max 2MB</span>
            `}
          </div>
          <input type="hidden" name="cover_url" id="edit-cover-data" value="${book.cover_url || ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Description</label>
          <textarea class="form-control" name="description" rows="3">${book.description || ''}</textarea>
        </div>
      </form>
    `,
    confirmText: 'Save Changes',
    onConfirm: async (overlay) => {
      const form = overlay.querySelector('form')!;
      if (!form.reportValidity()) return false;

      const fd = new FormData(form);
      const coverData = (document.getElementById('edit-cover-data') as HTMLInputElement)?.value;
      const data: Partial<api.Book> = {
        title: fd.get('title') as string,
        author: fd.get('author') as string,
        isbn: (fd.get('isbn') as string) || null,
        genre: (fd.get('genre') as string) || null,
        total_copies: parseInt(fd.get('total_copies') as string) || book.total_copies,
        published_year: fd.get('published_year') ? parseInt(fd.get('published_year') as string) : null,
        cover_url: coverData || null,
        description: (fd.get('description') as string) || null,
      };

      await api.updateBook(bookId, data);
      showToast(`Updated "${data.title}" details.`);
      switchTab('books');
    }
  });

  // Attach image upload handler for Edit Book modal
  setupCoverUpload('edit-cover-file', 'edit-cover-zone', 'edit-cover-data');

  // Handle remove button if image exists
  document.getElementById('edit-cover-remove')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const zone = document.getElementById('edit-cover-zone')!;
    const dataInput = document.getElementById('edit-cover-data') as HTMLInputElement;
    dataInput.value = '';
    zone.classList.remove('has-preview');
    zone.innerHTML = `
      <input type="file" accept="image/*" id="edit-cover-file">
      <span class="cover-upload-icon">🖼️</span>
      <span class="cover-upload-text">Click to upload a cover image</span>
      <span class="cover-upload-hint">JPG, PNG, or WebP • Max 2MB</span>
    `;
    setupCoverUpload('edit-cover-file', 'edit-cover-zone', 'edit-cover-data');
  });
}

function triggerDeleteBookModal(bookId: string) {
  const book = books.find(b => b.id === bookId);
  if (!book) return;

  openModal({
    title: '⚠️ Delete Book',
    body: `
      <p style="margin-bottom: 1rem;">Are you absolutely sure you want to delete <strong>"${book.title}"</strong>?</p>
      <p style="color: var(--danger); font-size: 0.85rem; font-weight: 600;">This will permanently remove the book and all its associated borrow history from the database.</p>
    `,
    confirmText: 'Yes, Delete Book',
    cancelText: 'Cancel',
    onConfirm: async () => {
      await api.deleteBook(bookId);
      showToast(`Successfully deleted "${book.title}".`, 'info');
      switchTab('books');
    }
  });
}

// ==========================================
// RENDER: BORROWERS VIEW
// ==========================================

async function renderBorrowers(container: HTMLElement) {
  borrowers = await api.getBorrowers();

  container.innerHTML = `
    <h2 class="section-header">
      <span>👥 Borrower Management</span>
      <button class="btn btn-primary" id="add-borrower-btn">➕ Register Borrower</button>
    </h2>

    <div class="filter-bar">
      <div class="search-input-wrapper">
        <input type="text" class="form-control" placeholder="Search by name or email..." id="borrower-search">
      </div>
    </div>

    <div class="card borrower-table-card">
      <table class="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Phone</th>
            <th>Registered Date</th>
            <th style="width: 80px; text-align: center;">Actions</th>
          </tr>
        </thead>
        <tbody id="borrowers-table-body">
          <!-- Populated dynamically -->
        </tbody>
      </table>
    </div>
  `;

  updateBorrowersTable();

  const searchInput = document.getElementById('borrower-search') as HTMLInputElement;
  searchInput.addEventListener('input', debounce(async () => {
    borrowers = await api.getBorrowers(searchInput.value);
    updateBorrowersTable();
  }, 300));

  document.getElementById('add-borrower-btn')?.addEventListener('click', () => triggerAddBorrowerModal());
}

function updateBorrowersTable() {
  const tbody = document.getElementById('borrowers-table-body')!;
  if (borrowers.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 3rem;">
          <div style="font-size: 2rem; margin-bottom: 0.5rem;">👥</div>
          <strong>No borrowers registered</strong><br>
          <span style="font-size: 0.8rem;">Create a borrower profile to start lending out books.</span>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = borrowers.map(b => {
    const regDate = new Date(b.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' });
    return `
      <tr data-id="${b.id}">
        <td class="borrower-name-cell">${b.name}</td>
        <td class="borrower-email-cell">${b.email}</td>
        <td class="borrower-phone-cell">${b.phone || '<span style="color: var(--text-muted)">N/A</span>'}</td>
        <td style="font-size: 0.85rem; color: var(--text-secondary);">${regDate}</td>
        <td style="text-align: center;">
          <button class="btn btn-danger btn-icon-only delete-borrower-trigger" title="Delete Borrower">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.delete-borrower-trigger').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const row = (e.currentTarget as HTMLElement).closest('tr')!;
      const bId = row.getAttribute('data-id')!;
      triggerDeleteBorrowerModal(bId);
    });
  });
}

function triggerAddBorrowerModal() {
  openModal({
    title: '👥 Register New Borrower',
    body: `
      <form id="add-borrower-form">
        <div class="form-group">
          <label class="form-label">Full Name *</label>
          <input type="text" class="form-control" name="name" required placeholder="e.g. Jane Doe">
        </div>
        <div class="form-group">
          <label class="form-label">Email Address *</label>
          <input type="email" class="form-control" name="email" required placeholder="e.g. jane@example.com">
        </div>
        <div class="form-group">
          <label class="form-label">Phone Number</label>
          <input type="tel" class="form-control" name="phone" placeholder="e.g. 555-0199">
        </div>
      </form>
    `,
    confirmText: 'Register Borrower',
    onConfirm: async (overlay) => {
      const form = overlay.querySelector('form')!;
      if (!form.reportValidity()) return false;

      const fd = new FormData(form);
      const data = {
        name: fd.get('name') as string,
        email: fd.get('email') as string,
        phone: (fd.get('phone') as string) || undefined,
      };

      await api.createBorrower(data);
      showToast(`Successfully registered ${data.name}!`);
      switchTab('borrowers');
    }
  });
}

function triggerDeleteBorrowerModal(bId: string) {
  const borrower = borrowers.find(b => b.id === bId);
  if (!borrower) return;

  openModal({
    title: '⚠️ Delete Borrower Profile',
    body: `
      <p style="margin-bottom: 1rem;">Delete <strong>"${borrower.name}"</strong> from your library database?</p>
      <p style="color: var(--danger); font-size: 0.85rem; font-weight: 600;">
        WARNING: This will automatically return or void any active book loans tied to this borrower.
      </p>
    `,
    confirmText: 'Confirm Delete',
    cancelText: 'Cancel',
    onConfirm: async () => {
      await api.deleteBorrower(bId);
      showToast(`Removed borrower profile: ${borrower.name}`, 'info');
      switchTab('borrowers');
    }
  });
}

// ==========================================
// RENDER: TRANSACTIONS VIEW
// ==========================================

async function renderTransactions(container: HTMLElement) {
  const [booksList, borrowersList, txList] = await Promise.all([
    api.getBooks(),
    api.getBorrowers(),
    api.getTransactions()
  ]);
  
  books = booksList;
  borrowers = borrowersList;
  transactions = txList;

  container.innerHTML = `
    <h2 class="section-header">
      <span>🔁 Lending Transactions</span>
    </h2>

    <div class="transactions-layout">
      <!-- Loan Creator Sidebar -->
      <div class="card" style="height: fit-content;">
        <h3 class="card-title">📖 New Book Loan</h3>
        <form id="borrow-book-form">
          <div class="form-group">
            <label class="form-label">Select Book</label>
            <select class="form-control" name="book_id" required>
              <option value="">-- Choose Book --</option>
              ${books.filter(b => b.available_copies > 0).map(b => `
                <option value="${b.id}">${b.title} (${b.available_copies} avail)</option>
              `).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Borrower Name</label>
            <input type="text" class="form-control" name="borrower_name" list="sidebar-borrowers-datalist" required placeholder="Type borrower name..." autocomplete="off">
            <datalist id="sidebar-borrowers-datalist">
              ${borrowers.map(b => `
                <option value="${b.name}"></option>
              `).join('')}
            </datalist>
            <small style="color: var(--text-muted); font-size: 0.75rem; margin-top: 0.25rem; display: block;">New names will be auto-registered as borrowers.</small>
          </div>
          <div class="form-group">
            <label class="form-label">Due Date</label>
            <input type="date" class="form-control" name="due_date" required>
          </div>
          <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 0.5rem;">Lend Book</button>
        </form>
      </div>

      <!-- History Table -->
      <div class="card">
        <div class="card-title" style="margin-bottom: 1.5rem; flex-wrap: wrap; gap: 1rem;">
          <span>Transaction History</span>
          <select class="form-control filter-select" id="tx-status-filter" style="width: 160px; padding: 0.4rem 0.75rem; font-size: 0.8rem;">
            <option value="">All Statuses</option>
            <option value="borrowed">Borrowed</option>
            <option value="returned">Returned</option>
            <option value="overdue">Overdue</option>
          </select>
        </div>
        <div style="overflow-x: auto;">
          <table class="table">
            <thead>
              <tr>
                <th>Book Title</th>
                <th>Borrower</th>
                <th>Lent On</th>
                <th>Due On</th>
                <th>Status</th>
                <th style="width: 80px; text-align: center;">Actions</th>
              </tr>
            </thead>
            <tbody id="tx-table-body">
              <!-- Rendered Dynamically -->
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const defaultDueDateInput = container.querySelector('input[name="due_date"]') as HTMLInputElement;
  if (defaultDueDateInput) {
    const date = new Date();
    date.setDate(date.getDate() + 14);
    defaultDueDateInput.value = date.toISOString().split('T')[0];
  }

  updateTransactionsTable();

  const borrowForm = document.getElementById('borrow-book-form') as HTMLFormElement;
  borrowForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!borrowForm.reportValidity()) return;

    const fd = new FormData(borrowForm);
    const borrowerName = (fd.get('borrower_name') as string).trim();
    if (!borrowerName) {
      showToast('Please enter a borrower name.', 'error');
      return;
    }

    const submitBtn = borrowForm.querySelector('button[type="submit"]') as HTMLButtonElement;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Processing...';

    try {
      // Find existing borrower by name (case-insensitive) or auto-create
      let borrowerId: string;
      const match = borrowers.find(b => b.name.toLowerCase() === borrowerName.toLowerCase());
      if (match) {
        borrowerId = match.id;
      } else {
        const slug = borrowerName.toLowerCase().replace(/\s+/g, '.') + '@library.local';
        const newBorrower = await api.createBorrower({ name: borrowerName, email: slug });
        borrowerId = newBorrower.id;
        showToast(`Auto-registered new borrower: ${borrowerName}`, 'info');
      }

      await api.borrowBook({
        book_id: fd.get('book_id') as string,
        borrower_id: borrowerId,
        due_date: fd.get('due_date') as string,
      });
      showToast('Book successfully loaned out!');
      switchTab('transactions');
    } catch (err: any) {
      showToast(err.message || 'Lending failed', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Lend Book';
    }
  });

  const statusFilter = document.getElementById('tx-status-filter') as HTMLSelectElement;
  statusFilter.addEventListener('change', async () => {
    transactions = await api.getTransactions(statusFilter.value);
    updateTransactionsTable();
  });
}

function updateTransactionsTable() {
  const tbody = document.getElementById('tx-table-body')!;
  if (transactions.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 3rem;">
          <div style="font-size: 2rem; margin-bottom: 0.5rem;">🔁</div>
          <strong>No transactions match filter</strong>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = transactions.map(t => {
    const borrowDateStr = new Date(t.borrow_date).toLocaleDateString(undefined, { dateStyle: 'short' });
    const dueDateStr = new Date(t.due_date).toLocaleDateString(undefined, { dateStyle: 'short' });
    const statusClass = t.status === 'returned' ? 'badge-returned' : t.status === 'overdue' ? 'badge-overdue' : 'badge-borrowed';

    return `
      <tr data-id="${t.id}">
        <td style="font-weight: 600;">${t.book_title}</td>
        <td>
          <span style="font-weight: 600; display: block;">${t.borrower_name}</span>
          <span style="font-size: 0.75rem; color: var(--text-muted);">${t.borrower_email}</span>
        </td>
        <td style="font-size: 0.85rem; color: var(--text-secondary);">${borrowDateStr}</td>
        <td style="font-size: 0.85rem; color: var(--text-secondary);">${dueDateStr}</td>
        <td><span class="recent-badge ${statusClass}">${t.status}</span></td>
        <td style="text-align: center;">
          ${t.status !== 'returned' ? `
            <button class="btn btn-secondary btn-icon-only return-book-trigger" title="Mark as Returned">↩️</button>
          ` : '<span style="color: var(--success); font-size: 1.25rem;">✓</span>'}
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.return-book-trigger').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const row = (e.currentTarget as HTMLElement).closest('tr')!;
      const txId = row.getAttribute('data-id')!;
      
      try {
        await api.returnBook(txId);
        showToast('Book returned successfully!');
        switchTab('transactions');
      } catch (err: any) {
        showToast(err.message || 'Returning failed', 'error');
      }
    });
  });
}

async function triggerBorrowFlow(bookId?: string) {
  const [booksList, borrowersList] = await Promise.all([
    api.getBooks(),
    api.getBorrowers()
  ]);
  
  const availableBooks = booksList.filter(b => b.available_copies > 0);
  if (availableBooks.length === 0) {
    showToast('There are no copies of any books available to borrow right now!', 'error');
    return;
  }
  // No longer require pre-registered borrowers — we auto-create them on submit

  const initialBook = bookId ? availableBooks.find(b => b.id === bookId) : null;
  const initialBookId = initialBook?.id || '';

  const defaultDueDate = new Date();
  defaultDueDate.setDate(defaultDueDate.getDate() + 14);
  const defaultDueDateStr = defaultDueDate.toISOString().split('T')[0];

  openModal({
    title: '🔁 Lend Book Out',
    body: `
      <form id="quick-borrow-form">
        <div class="form-group">
          <label class="form-label">Book to Borrow *</label>
          <select class="form-control" name="book_id" required>
            <option value="">-- Select Book --</option>
            ${availableBooks.map(b => `
              <option value="${b.id}" ${b.id === initialBookId ? 'selected' : ''}>${b.title} (${b.available_copies} available)</option>
            `).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Borrower Name *</label>
          <input type="text" class="form-control" name="borrower_name" list="modal-borrowers-datalist" required placeholder="Type borrower name..." autocomplete="off">
          <datalist id="modal-borrowers-datalist">
            ${borrowersList.map(b => `
              <option value="${b.name}"></option>
            `).join('')}
          </datalist>
          <small style="color: var(--text-muted); font-size: 0.75rem; margin-top: 0.25rem; display: block;">New names will be auto-registered.</small>
        </div>
        <div class="form-group">
          <label class="form-label">Due Date *</label>
          <input type="date" class="form-control" name="due_date" value="${defaultDueDateStr}" required>
        </div>
      </form>
    `,
    confirmText: 'Lend Book',
    onConfirm: async (overlay) => {
      const form = overlay.querySelector('form')!;
      if (!form.reportValidity()) return false;

      const fd = new FormData(form);
      const borrowerName = (fd.get('borrower_name') as string).trim();
      if (!borrowerName) {
        showToast('Please enter a borrower name.', 'error');
        return false;
      }

      // Find existing borrower by name (case-insensitive) or auto-create
      let borrowerId: string;
      const match = borrowersList.find(b => b.name.toLowerCase() === borrowerName.toLowerCase());
      if (match) {
        borrowerId = match.id;
      } else {
        const slug = borrowerName.toLowerCase().replace(/\s+/g, '.') + '@library.local';
        const newBorrower = await api.createBorrower({ name: borrowerName, email: slug });
        borrowerId = newBorrower.id;
        showToast(`Auto-registered new borrower: ${borrowerName}`, 'info');
      }

      await api.borrowBook({
        book_id: fd.get('book_id') as string,
        borrower_id: borrowerId,
        due_date: fd.get('due_date') as string,
      });
      showToast('Book loan recorded successfully!');
      
      if (currentTab !== 'borrowers') {
        switchTab(currentTab);
      }
    }
  });
}

// ==========================================
// UTILITY FUNCTIONS
// ==========================================

function debounce<T extends (...args: any[]) => void>(fn: T, delay: number): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return function (this: any, ...args: Parameters<T>) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

function setupCoverUpload(fileInputId: string, zoneId: string, hiddenInputId: string) {
  const zone = document.getElementById(zoneId);
  const hiddenInput = document.getElementById(hiddenInputId) as HTMLInputElement | null;
  if (!zone || !hiddenInput) return;

  // Set up drag and drop once
  if (!(zone as any)._coverUploadInitialized) {
    (zone as any)._coverUploadInitialized = true;

    ['dragenter', 'dragover'].forEach(eventName => {
      zone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        zone.classList.add('dragover');
      }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
      zone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        zone.classList.remove('dragover');
      }, false);
    });

    zone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt?.files;
      if (files && files.length > 0) {
        const fileInput = document.getElementById(fileInputId) as HTMLInputElement | null;
        if (fileInput) {
          fileInput.files = files;
          handleFile(files[0]);
        }
      }
    });
  }

  const fileInput = document.getElementById(fileInputId) as HTMLInputElement | null;
  if (fileInput) {
    fileInput.addEventListener('change', () => {
      const files = fileInput.files;
      if (files && files.length > 0) {
        handleFile(files[0]);
      }
    });
  }

  function handleFile(file: File) {
    if (!file.type.startsWith('image/')) {
      showToast('Please upload an image file.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('Cover image size must be under 2MB.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const base64Data = e.target?.result as string;
      hiddenInput!.value = base64Data;

      zone!.classList.add('has-preview');
      zone!.innerHTML = `
        <input type="file" accept="image/*" id="${fileInputId}">
        <img src="${base64Data}" class="cover-preview-img" alt="Cover preview">
        <button type="button" class="cover-upload-remove" id="${zoneId}-remove">Remove</button>
      `;

      setupCoverUpload(fileInputId, zoneId, hiddenInputId);

      document.getElementById(`${zoneId}-remove`)?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        hiddenInput!.value = '';
        zone!.classList.remove('has-preview');
        zone!.innerHTML = `
          <input type="file" accept="image/*" id="${fileInputId}">
          <span class="cover-upload-icon">🖼️</span>
          <span class="cover-upload-text">Click to upload a cover image</span>
          <span class="cover-upload-hint">JPG, PNG, or WebP • Max 2MB</span>
        `;
        setupCoverUpload(fileInputId, zoneId, hiddenInputId);
      });
    };
    reader.readAsDataURL(file);
  }
}

async function renderSystemView(container: HTMLElement) {
  const [booksList, borrowersList] = await Promise.all([
    api.getAllBooks(),
    api.getAllBorrowers()
  ]);

  // Group books by userId
  const booksByUserId: Record<string, { creatorName: string; list: api.Book[] }> = {};
  booksList.forEach(b => {
    const uid = b.userId || 'unknown';
    const name = b.creatorName || (uid === currentUser?.uid ? (currentUser.displayName || currentUser.email || 'You') : 'Anonymous User');
    if (!booksByUserId[uid]) {
      booksByUserId[uid] = { creatorName: name, list: [] };
    }
    booksByUserId[uid].list.push(b);
  });

  // Group borrowers by userId
  const borrowersByUserId: Record<string, { creatorName: string; list: api.Borrower[] }> = {};
  borrowersList.forEach(b => {
    const uid = b.userId || 'unknown';
    const name = b.creatorName || (uid === currentUser?.uid ? (currentUser.displayName || currentUser.email || 'You') : 'Anonymous User');
    if (!borrowersByUserId[uid]) {
      borrowersByUserId[uid] = { creatorName: name, list: [] };
    }
    borrowersByUserId[uid].list.push(b);
  });

  // Collect all unique userIds
  const allUserIds = Array.from(new Set([
    ...Object.keys(booksByUserId),
    ...Object.keys(borrowersByUserId)
  ]));

  if (allUserIds.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">👥</div>
        <div class="empty-title">No system contributions found</div>
        <div class="empty-subtitle">No users have contributed any books or borrowers yet.</div>
      </div>
    `;
    return;
  }

  // Generate user overview stats for the sidebar
  const userStats = allUserIds.map(uid => {
    const bookGroup = booksByUserId[uid];
    const borrowerGroup = borrowersByUserId[uid];
    const creatorName = bookGroup?.creatorName || borrowerGroup?.creatorName || 'Anonymous User';
    const booksCount = bookGroup?.list.length || 0;
    const borrowersCount = borrowerGroup?.list.length || 0;

    return {
      uid,
      creatorName,
      booksCount,
      borrowersCount
    };
  }).sort((a, b) => (b.booksCount + b.borrowersCount) - (a.booksCount + a.borrowersCount)); // Sort by contribution quantity

  container.innerHTML = `
    <h2 class="section-header">
      <span>👥 System & Users Overview</span>
    </h2>

    <div class="system-layout">
      <!-- Left sidebar: Users list -->
      <div class="system-user-list" id="system-user-list">
        ${userStats.map((u, index) => `
          <div class="system-user-card ${index === 0 ? 'active' : ''}" data-uid="${u.uid}">
            <span style="font-size: 1.5rem;">👤</span>
            <div class="system-user-info">
              <span class="system-user-title">${u.creatorName}</span>
              <span class="system-user-meta">📚 ${u.booksCount} books • 👥 ${u.borrowersCount} borrowers</span>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Right panel: Active user contributions details -->
      <div class="system-detail-panel" id="system-detail-panel">
        <!-- Rendered dynamically depending on the selected user card -->
      </div>
    </div>
  `;

  // Function to render active user's details on the right panel
  const renderDetailPanel = (uid: string) => {
    const userStat = userStats.find(u => u.uid === uid)!;
    const userBooks = booksByUserId[uid]?.list || [];
    const userBorrowers = borrowersByUserId[uid]?.list || [];

    const detailContainer = document.getElementById('system-detail-panel')!;
    detailContainer.innerHTML = `
      <div class="card" style="margin-bottom: 0px;">
        <h3 class="card-title" style="margin-bottom: 0px;">
          <span>👤 ${userStat.creatorName}'s Contributions</span>
        </h3>
        <p style="font-size: 0.85rem; color: var(--text-secondary); margin-top: 0.5rem;">
          View read-only assets added to L.B.T.S by this librarian. Actions (editing, deleting, lending) are not permitted on assets created by other users.
        </p>
      </div>

      <!-- Books Grid (Read-Only) -->
      <div class="system-books-section">
        <h4 style="font-size: 1.1rem; font-weight: 700;">📚 Contributed Books (${userBooks.length})</h4>
        ${userBooks.length === 0 ? `
          <div style="padding: 2rem; text-align: center; color: var(--text-muted); background: rgba(255, 255, 255, 0.01); border: 1px dashed var(--border-color); border-radius: var(--radius-md);">
            No books contributed.
          </div>
        ` : `
          <div class="system-book-grid">
            ${userBooks.map(book => {
              return `
                <div class="system-book-card">
                  <div class="system-book-cover">
                    ${book.cover_url ? `<img src="${book.cover_url}" alt="${book.title}">` : ''}
                  </div>
                  <div class="system-book-info">
                    <span class="system-book-title" title="${book.title}">${book.title}</span>
                    <span class="system-book-author" title="${book.author}">${book.author}</span>
                  </div>
                  <div class="system-book-meta">
                    <span>Stock: ${book.available_copies} / ${book.total_copies}</span>
                    <span>${book.published_year || 'Unknown'}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- Borrowers Table (Read-Only) -->
      <div class="system-books-section">
        <h4 style="font-size: 1.1rem; font-weight: 700;">👥 Contributed Borrowers (${userBorrowers.length})</h4>
        ${userBorrowers.length === 0 ? `
          <div style="padding: 2rem; text-align: center; color: var(--text-muted); background: rgba(255, 255, 255, 0.01); border: 1px dashed var(--border-color); border-radius: var(--radius-md);">
            No borrowers registered.
          </div>
        ` : `
          <div class="card borrower-table-card" style="padding: 0px; overflow: hidden;">
            <table class="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                ${userBorrowers.map(b => `
                  <tr>
                    <td class="borrower-name-cell">${b.name}</td>
                    <td class="borrower-email-cell">${b.email}</td>
                    <td class="borrower-phone-cell">${b.phone || 'N/A'}</td>
                    <td style="font-size: 0.8rem; color: var(--text-muted);">${new Date(b.created_at).toLocaleDateString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  };

  // Render first user details by default
  renderDetailPanel(userStats[0].uid);

  // Set up click handlers on user cards
  const userCards = container.querySelectorAll('.system-user-card');
  userCards.forEach(card => {
    card.addEventListener('click', (e) => {
      userCards.forEach(c => c.classList.remove('active'));
      const activeCard = e.currentTarget as HTMLElement;
      activeCard.classList.add('active');
      const uid = activeCard.getAttribute('data-uid')!;
      renderDetailPanel(uid);
    });
  });
}


