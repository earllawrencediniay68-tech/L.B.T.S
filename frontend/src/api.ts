import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc,
  updateDoc, 
  query, 
  where, 
  runTransaction,
  writeBatch
} from 'firebase/firestore';
import { db, auth } from './firebase.ts';

// ==========================================
// TYPES
// ==========================================

export interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string | null;
  genre: string | null;
  cover_url: string | null;
  total_copies: number;
  available_copies: number;
  description: string | null;
  published_year: number | null;
  created_at: string;
  updated_at: string;
  userId?: string;
  creatorName?: string;
}

export interface Borrower {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  created_at: string;
  userId?: string;
  creatorName?: string;
}

export interface Transaction {
  id: string;
  book_id: string;
  borrower_id: string;
  borrow_date: string;
  due_date: string;
  return_date: string | null;
  status: 'borrowed' | 'returned' | 'overdue';
  book_title?: string;
  book_author?: string;
  borrower_name?: string;
  borrower_email?: string;
  userId?: string;
}

export interface Stats {
  totalBooks: number;
  totalBorrowers: number;
  activeBorrows: number;
  totalCopies: number;
  availableCopies: number;
  recentTransactions: Transaction[];
  genreStats: { genre: string; count: number }[];
}

// Helper to get active user ID
function getUserId(): string {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  return user.uid;
}

// ==========================================
// BOOK ENDPOINTS
// ==========================================

export async function getBooks(params?: { search?: string; genre?: string; available?: string }): Promise<Book[]> {
  const uid = getUserId();
  const booksRef = collection(db, 'books');
  const q = query(booksRef, where('userId', '==', uid));
  const snap = await getDocs(q);
  
  let list: Book[] = [];
  snap.forEach(docSnap => {
    list.push({ id: docSnap.id, ...docSnap.data() } as Book);
  });

  // Client-side search and filters
  if (params?.search) {
    const term = params.search.toLowerCase();
    list = list.filter(b => 
      b.title.toLowerCase().includes(term) || 
      b.author.toLowerCase().includes(term) || 
      (b.isbn && b.isbn.toLowerCase().includes(term))
    );
  }

  if (params?.genre) {
    list = list.filter(b => b.genre === params.genre);
  }

  if (params?.available === 'true') {
    list = list.filter(b => b.available_copies > 0);
  }

  // Sort by title
  return list.sort((a, b) => a.title.localeCompare(b.title));
}

export async function getBook(id: string): Promise<Book> {
  const docRef = doc(db, 'books', id);
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists()) throw new Error('Book not found');
  return { id: docSnap.id, ...docSnap.data() } as Book;
}

export async function createBook(data: Partial<Book>): Promise<Book> {
  const uid = getUserId();
  const id = crypto.randomUUID();
  const copies = data.total_copies || 1;
  const now = new Date().toISOString();
  
  const user = auth.currentUser;
  const creatorName = user ? (user.displayName || user.email || 'Anonymous') : 'Anonymous';

  const bookData: Omit<Book, 'id'> = {
    title: data.title || '',
    author: data.author || '',
    isbn: data.isbn || null,
    genre: data.genre || null,
    cover_url: data.cover_url || null,
    total_copies: copies,
    available_copies: copies,
    description: data.description || null,
    published_year: data.published_year || null,
    created_at: now,
    updated_at: now,
    userId: uid,
    creatorName: creatorName
  };

  await setDoc(doc(db, 'books', id), bookData);
  return { id, ...bookData } as Book;
}

export async function updateBook(id: string, data: Partial<Book>): Promise<Book> {
  const docRef = doc(db, 'books', id);
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists()) throw new Error('Book not found');
  const existing = docSnap.data() as Book;

  const newTotal = data.total_copies !== undefined ? data.total_copies : existing.total_copies;
  const diff = newTotal - existing.total_copies;
  const newAvailable = Math.max(0, existing.available_copies + diff);

  const updatedData = {
    title: data.title || existing.title,
    author: data.author || existing.author,
    isbn: data.isbn !== undefined ? data.isbn : existing.isbn,
    genre: data.genre !== undefined ? data.genre : existing.genre,
    cover_url: data.cover_url !== undefined ? data.cover_url : existing.cover_url,
    total_copies: newTotal,
    available_copies: newAvailable,
    description: data.description !== undefined ? data.description : existing.description,
    published_year: data.published_year !== undefined ? data.published_year : existing.published_year,
    updated_at: new Date().toISOString()
  };

  await updateDoc(docRef, updatedData);
  return { ...existing, ...updatedData, id } as Book;
}

export async function deleteBook(id: string): Promise<{ message: string }> {
  // Check if transactions are referencing this book
  const uid = getUserId();
  const txRef = collection(db, 'transactions');
  const q = query(txRef, where('userId', '==', uid), where('book_id', '==', id));
  const snap = await getDocs(q);

  // Batch delete the book and its transactions
  const batch = writeBatch(db);
  batch.delete(doc(db, 'books', id));
  snap.forEach(docSnap => {
    batch.delete(doc(db, 'transactions', docSnap.id));
  });

  await batch.commit();
  return { message: 'Book deleted' };
}

export async function getGenres(): Promise<string[]> {
  const booksList = await getBooks();
  const genresSet = new Set<string>();
  booksList.forEach(b => {
    if (b.genre) genresSet.add(b.genre);
  });
  return Array.from(genresSet).sort();
}

// ==========================================
// BORROWER ENDPOINTS
// ==========================================

export async function getBorrowers(search?: string): Promise<Borrower[]> {
  const uid = getUserId();
  const borrowersRef = collection(db, 'borrowers');
  const q = query(borrowersRef, where('userId', '==', uid));
  const snap = await getDocs(q);

  let list: Borrower[] = [];
  snap.forEach(docSnap => {
    list.push({ id: docSnap.id, ...docSnap.data() } as Borrower);
  });

  if (search) {
    const term = search.toLowerCase();
    list = list.filter(b => 
      b.name.toLowerCase().includes(term) || 
      b.email.toLowerCase().includes(term)
    );
  }

  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createBorrower(data: { name: string; email: string; phone?: string }): Promise<Borrower> {
  const uid = getUserId();
  
  // Enforce unique emails within this user's records
  const existingBorrowers = await getBorrowers();
  const emailExists = existingBorrowers.some(b => b.email.toLowerCase() === data.email.toLowerCase());
  if (emailExists) throw new Error('Email already exists');

  const id = crypto.randomUUID();
  
  const user = auth.currentUser;
  const creatorName = user ? (user.displayName || user.email || 'Anonymous') : 'Anonymous';

  const borrowerData: Omit<Borrower, 'id'> = {
    name: data.name,
    email: data.email,
    phone: data.phone || null,
    created_at: new Date().toISOString(),
    userId: uid,
    creatorName: creatorName
  };

  await setDoc(doc(db, 'borrowers', id), borrowerData);
  return { id, ...borrowerData } as Borrower;
}

export async function deleteBorrower(id: string): Promise<{ message: string }> {
  // Batch delete borrower and their active loans
  const uid = getUserId();
  const txRef = collection(db, 'transactions');
  const q = query(txRef, where('userId', '==', uid), where('borrower_id', '==', id));
  const snap = await getDocs(q);

  const batch = writeBatch(db);
  batch.delete(doc(db, 'borrowers', id));
  
  snap.forEach(docSnap => {
    batch.delete(doc(db, 'transactions', docSnap.id));
  });

  await batch.commit();
  return { message: 'Borrower deleted' };
}

// ==========================================
// TRANSACTION ENDPOINTS
// ==========================================

export async function getTransactions(status?: string): Promise<Transaction[]> {
  const uid = getUserId();
  const txRef = collection(db, 'transactions');
  const q = query(txRef, where('userId', '==', uid));
  const snap = await getDocs(q);

  let list: Transaction[] = [];
  const now = new Date();
  
  snap.forEach(docSnap => {
    const tx = { id: docSnap.id, ...docSnap.data() } as Transaction;
    
    // Automatically flag overdue statuses dynamically
    if (tx.status === 'borrowed' && new Date(tx.due_date) < now) {
      tx.status = 'overdue';
    }
    list.push(tx);
  });

  if (status) {
    list = list.filter(t => t.status === status);
  }

  // Sort by borrow date descending
  return list.sort((a, b) => b.borrow_date.localeCompare(a.borrow_date));
}

export async function borrowBook(data: { book_id: string; borrower_id: string; due_date: string }): Promise<Transaction> {
  const uid = getUserId();
  const txId = crypto.randomUUID();
  const now = new Date().toISOString();

  // Perform multi-document database transaction for concurrency safety
  await runTransaction(db, async (transaction) => {
    const bookRef = doc(db, 'books', data.book_id);
    const borrowerRef = doc(db, 'borrowers', data.borrower_id);
    
    const bookSnap = await transaction.get(bookRef);
    const borrowerSnap = await transaction.get(borrowerRef);

    if (!bookSnap.exists()) throw new Error('Book not found');
    if (!borrowerSnap.exists()) throw new Error('Borrower not found');

    const book = bookSnap.data() as Book;
    const borrower = borrowerSnap.data() as Borrower;

    if (book.available_copies <= 0) throw new Error('No copies available');

    // Decrement available copy
    transaction.update(bookRef, { 
      available_copies: book.available_copies - 1,
      updated_at: now
    });

    // Create loan transaction (denormalized for hyper-fast client listing)
    const txData: Omit<Transaction, 'id'> = {
      book_id: data.book_id,
      borrower_id: data.borrower_id,
      borrow_date: now,
      due_date: data.due_date,
      return_date: null,
      status: 'borrowed',
      book_title: book.title,
      book_author: book.author,
      borrower_name: borrower.name,
      borrower_email: borrower.email,
      userId: uid
    };

    transaction.set(doc(db, 'transactions', txId), txData);
  });

  // Fetch and return the newly created transaction
  const txSnap = await getDoc(doc(db, 'transactions', txId));
  return { id: txId, ...txSnap.data() } as Transaction;
}

export async function returnBook(id: string): Promise<Transaction> {
  const now = new Date().toISOString();
  const txRef = doc(db, 'transactions', id);

  await runTransaction(db, async (transaction) => {
    const txSnap = await transaction.get(txRef);
    if (!txSnap.exists()) throw new Error('Transaction not found');
    const tx = txSnap.data() as Transaction;
    if (tx.status === 'returned') throw new Error('Book already returned');

    const bookRef = doc(db, 'books', tx.book_id);
    const bookSnap = await transaction.get(bookRef);
    if (!bookSnap.exists()) throw new Error('Book not found');
    const book = bookSnap.data() as Book;

    // Increment available copies
    transaction.update(bookRef, { 
      available_copies: book.available_copies + 1,
      updated_at: now
    });

    // Mark transaction returned
    transaction.update(txRef, { 
      status: 'returned',
      return_date: now
    });
  });

  const updatedSnap = await getDoc(txRef);
  return { id, ...updatedSnap.data() } as Transaction;
}

// ==========================================
// STATS ENDPOINT
// ==========================================

export async function getStats(): Promise<Stats> {
  const [booksList, borrowersList, txList] = await Promise.all([
    getBooks(),
    getBorrowers(),
    getTransactions()
  ]);

  const activeBorrows = txList.filter(t => t.status === 'borrowed' || t.status === 'overdue').length;
  const totalCopies = booksList.reduce((acc, b) => acc + b.total_copies, 0);
  const availableCopies = booksList.reduce((acc, b) => acc + b.available_copies, 0);
  const recentTransactions = txList.slice(0, 5);

  // GenreStats
  const genreCounts: { [key: string]: number } = {};
  booksList.forEach(b => {
    if (b.genre) {
      genreCounts[b.genre] = (genreCounts[b.genre] || 0) + 1;
    }
  });

  const genreStats = Object.entries(genreCounts)
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalBooks: booksList.length,
    totalBorrowers: borrowersList.length,
    activeBorrows,
    totalCopies,
    availableCopies,
    recentTransactions,
    genreStats
  };
}

export async function seedBooks(): Promise<void> {
  const uid = getUserId();
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  
  const popularBooks: Omit<Book, 'id'>[] = [
    {
      title: 'The Hobbit',
      author: 'J.R.R. Tolkien',
      isbn: '9780261103252',
      genre: 'Fantasy',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780261103252-L.jpg',
      total_copies: 3,
      available_copies: 3,
      description: 'Bilbo Baggins is a hobbit who enjoys a comfortable, unambitious life, rarely traveling any farther than his pantry or cellar. But his contentment is disturbed when the wizard Gandalf and a company of dwarves arrive on his doorstep.',
      published_year: 1937,
      created_at: now,
      updated_at: now,
      userId: uid
    },
    {
      title: '1984',
      author: 'George Orwell',
      isbn: '9780451524935',
      genre: 'Dystopian',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780451524935-L.jpg',
      total_copies: 4,
      available_copies: 4,
      description: 'Winston Smith reins in his rebellion against the Party and its omnipresent leader Big Brother. In a world where thinking differently is a crime, his thoughts are dangerous.',
      published_year: 1949,
      created_at: now,
      updated_at: now,
      userId: uid
    },
    {
      title: 'To Kill a Mockingbird',
      author: 'Harper Lee',
      isbn: '9780446310789',
      genre: 'Classics',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780446310789-L.jpg',
      total_copies: 2,
      available_copies: 2,
      description: 'The memorable novel of a childhood in a sleepy Southern town and the crisis of conscience that rocked it, To Kill a Mockingbird became both an instant bestseller and a critical success.',
      published_year: 1960,
      created_at: now,
      updated_at: now,
      userId: uid
    },
    {
      title: 'The Great Gatsby',
      author: 'F. Scott Fitzgerald',
      isbn: '9780743273565',
      genre: 'Classics',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780743273565-L.jpg',
      total_copies: 3,
      available_copies: 3,
      description: 'Set in the glamorous, roaring twenties, this story of the mysteriously wealthy Jay Gatsby and his love for the beautiful Daisy Buchanan is an exquisite portrait of the American dream.',
      published_year: 1925,
      created_at: now,
      updated_at: now,
      userId: uid
    },
    {
      title: "Harry Potter and the Sorcerer's Stone",
      author: 'J.K. Rowling',
      isbn: '9780590353427',
      genre: 'Fantasy',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780590353427-L.jpg',
      total_copies: 5,
      available_copies: 5,
      description: 'Harry Potter has no idea how famous he is. That is because he is being raised by his miserable aunt and uncle who are terrified he will discover he is a wizard.',
      published_year: 1997,
      created_at: now,
      updated_at: now,
      userId: uid
    },
    {
      title: 'Dune',
      author: 'Frank Herbert',
      isbn: '9780441172719',
      genre: 'Sci-Fi',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780441172719-L.jpg',
      total_copies: 2,
      available_copies: 2,
      description: 'Set on the desert planet Arrakis, Dune is the story of the boy Paul Atreides, who would become the mysterious man known as Muad\'Dib. He would avenge the traitorous plot against his noble family.',
      published_year: 1965,
      created_at: now,
      updated_at: now,
      userId: uid
    },
    {
      title: 'Frankenstein',
      author: 'Mary Shelley',
      isbn: '9780198185901',
      genre: 'Horror',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780198185901-L.jpg',
      total_copies: 3,
      available_copies: 3,
      description: 'A young scientist, Victor Frankenstein, creates a sapient creature in an unorthodox scientific experiment.',
      published_year: 1818,
      created_at: now,
      updated_at: now,
      userId: uid
    },
    {
      title: 'The Catcher in the Rye',
      author: 'J.D. Salinger',
      isbn: '9780316769174',
      genre: 'Fiction',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780316769174-L.jpg',
      total_copies: 4,
      available_copies: 4,
      description: 'The story of teenage rebellion and alienation of Holden Caulfield in New York City.',
      published_year: 1951,
      created_at: now,
      updated_at: now,
      userId: uid
    },
    {
      title: 'Pride and Prejudice',
      author: 'Jane Austen',
      isbn: '9780141439518',
      genre: 'Romance',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780141439518-L.jpg',
      total_copies: 3,
      available_copies: 3,
      description: 'It follows the turbulent relationship between Elizabeth Bennet, the daughter of a country gentleman, and Fitzwilliam Darcy, a rich aristocratic landowner.',
      published_year: 1813,
      created_at: now,
      updated_at: now,
      userId: uid
    },
    {
      title: 'The Odyssey',
      author: 'Homer',
      isbn: '9780140268867',
      genre: 'Classics',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780140268867-L.jpg',
      total_copies: 2,
      available_copies: 2,
      description: 'The epic tale of Odysseus\' ten-year journey home to Ithaca after the fall of Troy.',
      published_year: 1996,
      created_at: now,
      updated_at: now,
      userId: uid
    }
  ];

  const popularBorrowers: Omit<Borrower, 'id'>[] = [
    {
      name: 'Alice Johnson',
      email: 'alice.j@example.com',
      phone: '555-0143',
      created_at: now,
      userId: uid
    },
    {
      name: 'Bob Smith',
      email: 'bob.smith@example.com',
      phone: '555-0182',
      created_at: now,
      userId: uid
    }
  ];
  
  popularBooks.forEach(book => {
    const id = crypto.randomUUID();
    batch.set(doc(db, 'books', id), book);
  });

  popularBorrowers.forEach(borrower => {
    const id = crypto.randomUUID();
    batch.set(doc(db, 'borrowers', id), borrower);
  });
  
  await batch.commit();
}

// Fetch all books across all users (for System View/Admin)
export async function getAllBooks(): Promise<Book[]> {
  const booksRef = collection(db, 'books');
  const snap = await getDocs(booksRef);
  const list: Book[] = [];
  snap.forEach(docSnap => {
    list.push({ id: docSnap.id, ...docSnap.data() } as Book);
  });
  return list.sort((a, b) => a.title.localeCompare(b.title));
}

// Fetch all borrowers across all users (for System View/Admin)
export async function getAllBorrowers(): Promise<Borrower[]> {
  const borrowersRef = collection(db, 'borrowers');
  const snap = await getDocs(borrowersRef);
  const list: Borrower[] = [];
  snap.forEach(docSnap => {
    list.push({ id: docSnap.id, ...docSnap.data() } as Borrower);
  });
  return list.sort((a, b) => a.name.localeCompare(b.name));
}
