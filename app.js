/**
 * LEDGER — Expense Tracker
 * Author: Claude (Anthropic)
 * Features: CRUD, Local Storage, Validation, Filter, Search, Toast, Modal
 */

// ─── STATE ──────────────────────────────────────────────
const STATE = {
  transactions: [],      // all transactions
  filter: 'all',         // 'all' | 'income' | 'expense'
  search: '',            // live search string
  pendingDeleteId: null, // id awaiting modal confirmation
};

// ─── CATEGORY EMOJI MAP ─────────────────────────────────
const CATEGORY_EMOJI = {
  'Salary':        '💼', 'Freelance':  '💻', 'Investment': '📈',
  'Gift':          '🎁', 'Other Income':'💰', 'Food':       '🍔',
  'Transport':     '🚗', 'Housing':    '🏠', 'Health':     '💊',
  'Entertainment': '🎬', 'Shopping':   '🛍️', 'Education':  '📚',
  'Utilities':     '💡', 'Other Expense': '📌',
};

// ─── DOM REFS ────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const form          = $('transactionForm');
const descInput     = $('txDescription');
const amountInput   = $('txAmount');
const typeInput     = $('txType');
const categoryInput = $('txCategory');
const incomeBtn     = $('incomeBtn');
const expenseBtn    = $('expenseBtn');
const totalBalance  = $('totalBalance');
const totalIncome   = $('totalIncome');
const totalExpenses = $('totalExpenses');
const balanceInd    = $('balanceIndicator');
const balanceAmt    = $('totalBalance');
const txList        = $('transactionList');
const emptyState    = $('emptyState');
const searchBox     = $('searchBox');
const clearAllBtn   = $('clearAllBtn');
const deleteModal   = $('deleteModal');
const cancelDelete  = $('cancelDelete');
const confirmDelete = $('confirmDelete');
const toast         = $('toast');
const descError     = $('descError');
const amountError   = $('amountError');

// ─── LOCAL STORAGE ───────────────────────────────────────
function save() {
  localStorage.setItem('ledger_transactions', JSON.stringify(STATE.transactions));
}

function load() {
  try {
    const raw = localStorage.getItem('ledger_transactions');
    STATE.transactions = raw ? JSON.parse(raw) : [];
  } catch {
    STATE.transactions = [];
  }
}

// ─── UTILITIES ───────────────────────────────────────────
function formatCurrency(amount) {
  return '₹' + Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ─── TOTALS ──────────────────────────────────────────────
function calcTotals() {
  const income   = STATE.transactions.filter(t => t.type === 'income')
                                     .reduce((s, t) => s + t.amount, 0);
  const expenses = STATE.transactions.filter(t => t.type === 'expense')
                                     .reduce((s, t) => s + t.amount, 0);
  const balance  = income - expenses;
  return { income, expenses, balance };
}

function renderTotals() {
  const { income, expenses, balance } = calcTotals();
  totalIncome.textContent   = formatCurrency(income);
  totalExpenses.textContent = formatCurrency(expenses);
  balanceAmt.textContent    = formatCurrency(balance);

  balanceAmt.classList.remove('positive', 'negative');
  if (balance > 0) {
    balanceAmt.classList.add('positive');
    balanceInd.style.background = 'var(--income)';
    balanceInd.style.width      = '80px';
  } else if (balance < 0) {
    balanceAmt.classList.add('negative');
    balanceInd.style.background = 'var(--expense)';
    balanceInd.style.width      = '80px';
  } else {
    balanceInd.style.background = 'var(--accent)';
    balanceInd.style.width      = '60px';
  }
}

// ─── TRANSACTION RENDERING ───────────────────────────────
function filteredTransactions() {
  return STATE.transactions
    .filter(t => {
      if (STATE.filter !== 'all' && t.type !== STATE.filter) return false;
      if (STATE.search) {
        const q = STATE.search.toLowerCase();
        return (
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function renderTransactions() {
  const items = filteredTransactions();
  txList.innerHTML = '';

  if (items.length === 0) {
    emptyState.classList.remove('hidden');
    txList.classList.add('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  txList.classList.remove('hidden');

  items.forEach((tx, i) => {
    const el = document.createElement('div');
    el.className = `tx-item ${tx.type}`;
    el.dataset.id = tx.id;
    el.style.animationDelay = `${i * 30}ms`;

    const sign  = tx.type === 'income' ? '+' : '−';
    const emoji = CATEGORY_EMOJI[tx.category] || '📌';

    el.innerHTML = `
      <div class="tx-icon">${emoji}</div>
      <div class="tx-body">
        <div class="tx-desc">${escapeHtml(tx.description)}</div>
        <div class="tx-meta">
          <span class="tx-category">${tx.category}</span>
          <span class="tx-date">${formatDate(tx.date)}</span>
        </div>
      </div>
      <div class="tx-right">
        <span class="tx-amount">${sign}${formatCurrency(tx.amount)}</span>
        <button class="tx-delete" data-id="${tx.id}" title="Delete">✕</button>
      </div>
    `;
    txList.appendChild(el);
  });
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ─── FORM VALIDATION ─────────────────────────────────────
function clearErrors() {
  descError.textContent   = '';
  amountError.textContent = '';
  descInput.classList.remove('error-field');
  amountInput.classList.remove('error-field');
}

function validate() {
  clearErrors();
  let valid = true;
  const desc   = descInput.value.trim();
  const amount = parseFloat(amountInput.value);

  if (!desc) {
    descError.textContent = 'Description is required.';
    descInput.classList.add('error-field');
    valid = false;
  } else if (desc.length < 2) {
    descError.textContent = 'At least 2 characters required.';
    descInput.classList.add('error-field');
    valid = false;
  }

  if (!amountInput.value) {
    amountError.textContent = 'Amount is required.';
    amountInput.classList.add('error-field');
    valid = false;
  } else if (isNaN(amount) || amount <= 0) {
    amountError.textContent = 'Enter a valid positive amount.';
    amountInput.classList.add('error-field');
    valid = false;
  } else if (amount > 10_000_000) {
    amountError.textContent = 'Amount too large (max ₹1 Cr).';
    amountInput.classList.add('error-field');
    valid = false;
  }

  return valid;
}

// ─── ADD TRANSACTION ─────────────────────────────────────
function addTransaction(e) {
  e.preventDefault();
  if (!validate()) return;

  const tx = {
    id:          generateId(),
    type:        typeInput.value,
    description: descInput.value.trim(),
    amount:      parseFloat(parseFloat(amountInput.value).toFixed(2)),
    category:    categoryInput.value,
    date:        new Date().toISOString(),
  };

  STATE.transactions.push(tx);
  save();
  renderTotals();
  renderTransactions();
  form.reset();
  clearErrors();
  setType('income'); // reset toggle
  showToast(`Transaction added successfully!`);
}

// ─── TYPE TOGGLE ─────────────────────────────────────────
function setType(type) {
  typeInput.value = type;
  incomeBtn.classList.toggle('active', type === 'income');
  expenseBtn.classList.toggle('active', type === 'expense');
}

incomeBtn.addEventListener('click', () => setType('income'));
expenseBtn.addEventListener('click', () => setType('expense'));

// ─── DELETE ──────────────────────────────────────────────
function requestDelete(id) {
  STATE.pendingDeleteId = id;
  deleteModal.classList.remove('hidden');
}

cancelDelete.addEventListener('click', () => {
  STATE.pendingDeleteId = null;
  deleteModal.classList.add('hidden');
});

confirmDelete.addEventListener('click', () => {
  const id = STATE.pendingDeleteId;
  if (!id) return;

  const el = txList.querySelector(`[data-id="${id}"]`);
  if (el) {
    el.classList.add('removing');
    el.addEventListener('animationend', () => {
      doDelete(id);
    }, { once: true });
  } else {
    doDelete(id);
  }

  deleteModal.classList.add('hidden');
  STATE.pendingDeleteId = null;
});

function doDelete(id) {
  STATE.transactions = STATE.transactions.filter(t => t.id !== id);
  save();
  renderTotals();
  renderTransactions();
  showToast('Transaction deleted.', true);
}

// Delegate delete button clicks
txList.addEventListener('click', (e) => {
  const btn = e.target.closest('.tx-delete');
  if (btn) requestDelete(btn.dataset.id);
});

// Close modal on overlay click
deleteModal.addEventListener('click', (e) => {
  if (e.target === deleteModal) {
    STATE.pendingDeleteId = null;
    deleteModal.classList.add('hidden');
  }
});

// ─── CLEAR ALL ───────────────────────────────────────────
clearAllBtn.addEventListener('click', () => {
  if (STATE.transactions.length === 0) {
    showToast('Nothing to clear.', true);
    return;
  }
  STATE.pendingDeleteId = '__all__';
  deleteModal.classList.remove('hidden');
  deleteModal.querySelector('.modal-title').textContent = 'Clear All Transactions?';
});

// Intercept "all" case in confirm
const origConfirm = confirmDelete.onclick;
confirmDelete.addEventListener('click', () => {
  if (STATE.pendingDeleteId === '__all__') {
    STATE.transactions = [];
    save();
    renderTotals();
    renderTransactions();
    deleteModal.classList.add('hidden');
    STATE.pendingDeleteId = null;
    deleteModal.querySelector('.modal-title').textContent = 'Delete Transaction?';
    showToast('All transactions cleared.');
  }
});

// ─── FILTER TABS ─────────────────────────────────────────
document.querySelectorAll('.filter-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    STATE.filter = btn.dataset.filter;
    renderTransactions();
  });
});

// ─── SEARCH ──────────────────────────────────────────────
let searchTimer;
searchBox.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    STATE.search = searchBox.value.trim();
    renderTransactions();
  }, 200);
});

// ─── TOAST ───────────────────────────────────────────────
let toastTimer;
function showToast(message, isError = false) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className   = 'toast' + (isError ? ' error-toast' : '');
  toast.classList.remove('hidden');
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 2800);
}

// ─── DATE HEADER ─────────────────────────────────────────
function renderDate() {
  const now = new Date();
  $('currentDate').textContent = now.toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).toUpperCase();
}

// ─── FORM SUBMIT ─────────────────────────────────────────
form.addEventListener('submit', addTransaction);

// Clear errors on input
descInput.addEventListener('input',   () => { descError.textContent = '';   descInput.classList.remove('error-field'); });
amountInput.addEventListener('input', () => { amountError.textContent = ''; amountInput.classList.remove('error-field'); });

// ─── INIT ────────────────────────────────────────────────
function init() {
  load();
  renderDate();
  renderTotals();
  renderTransactions();
}

init();
