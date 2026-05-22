import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut as firebaseSignOut, 
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth } from './firebase.ts';

const googleProvider = new GoogleAuthProvider();

// Handle user sign up
export async function signUp(email: string, name: string, password: string): Promise<User> {
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  // Set the display name for the user profile
  await updateProfile(userCredential.user, { displayName: name });
  return userCredential.user;
}

// Handle user sign in
export async function signIn(email: string, password: string): Promise<User> {
  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  return userCredential.user;
}

// Handle Google sign in
export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

// Handle user sign out
export async function signOut(): Promise<void> {
  await firebaseSignOut(auth);
}
