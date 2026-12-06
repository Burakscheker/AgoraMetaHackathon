// Checks firestore.rules against the local emulators. Start them first, from the repo root:
//   npx firebase-tools emulators:start --only auth,firestore --project demo-healthops
// then, from mobile/: npm run test:rules
import assert from 'node:assert/strict';

import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import {
  addDoc,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  setLogLevel,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

// Denied writes are the point of this script; keep the SDK from logging each one.
setLogLevel('silent');

const config = { apiKey: 'demo-key', projectId: 'demo-healthops', appId: 'demo' };

async function client(name) {
  const app = initializeApp(config, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = (await import('firebase/firestore')).getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const { user } = await signInAnonymously(auth);
  return { db, uid: user.uid };
}

let failures = 0;
async function expect(kind, what, promise) {
  try {
    await promise;
    if (kind === 'deny') throw new Error('was allowed');
    console.log(`  ok   allowed: ${what}`);
  } catch (e) {
    if (kind === 'deny' && e?.code === 'permission-denied') return console.log(`  ok   denied:  ${what}`);
    failures++;
    console.log(`  FAIL ${what}: ${e?.code ?? e?.message}`);
  }
}

const profile = (name, points = 0) => ({ displayName: name, avatar: name, points, badges: [], persona: null, createdAt: serverTimestamp() });
const postBody = (authorId, extra = {}) => ({ authorId, authorName: 'x', authorAvatar: 'x', text: 'hi', image: null, card: null, likeCount: 0, createdAt: serverTimestamp(), ...extra });

const A = await client('A');
const B = await client('B');

console.log('profiles and private data');
await expect('allow', 'A creates own profile', setDoc(doc(A.db, 'users', A.uid), profile('A')));
await expect('allow', 'A logs a night', setDoc(doc(A.db, 'users', A.uid, 'nights', '2026-12-01'), { date: '2026-12-01', sleepHours: 7 }));
await expect('allow', 'B reads A’s public profile', getDoc(doc(B.db, 'users', A.uid)));
await expect('deny', 'B reads A’s night', getDoc(doc(B.db, 'users', A.uid, 'nights', '2026-12-01')));
await expect('deny', 'B writes into A’s meals', setDoc(doc(B.db, 'users', A.uid, 'meals', 'm1'), { totalKcal: 1 }));
await expect('deny', 'B overwrites A’s profile', setDoc(doc(B.db, 'users', A.uid), profile('hacked', 999)));
await expect('deny', 'B starts with 500 points', setDoc(doc(B.db, 'users', B.uid), profile('B', 500)));
await expect('allow', 'B creates own profile', setDoc(doc(B.db, 'users', B.uid), profile('B')));

console.log('own foods, blood tests and the shared food cache');
const myFood = { name: 'Ülker Albeni', foodId: 'web:ulker_albeni', unit: 'adet', gramsPerUnit: 40, per100: { kcal: 496 }, uses: 1, updatedAt: serverTimestamp() };
const lab = { date: '2026-11-28', fasting: true, values: [{ id: 'ldl', value: 142, unit: 'mg/dL', status: 'borderline' }], createdAt: serverTimestamp() };
await expect('allow', 'A saves an own food', setDoc(doc(A.db, 'users', A.uid, 'myFoods', 'ulker_albeni'), myFood));
await expect('allow', 'A reads own food', getDoc(doc(A.db, 'users', A.uid, 'myFoods', 'ulker_albeni')));
await expect('deny', 'B reads A’s own food', getDoc(doc(B.db, 'users', A.uid, 'myFoods', 'ulker_albeni')));
await expect('deny', 'B writes into A’s own foods', setDoc(doc(B.db, 'users', A.uid, 'myFoods', 'x'), myFood));
await expect('allow', 'A saves a blood test', setDoc(doc(A.db, 'users', A.uid, 'labs', 'l1'), lab));
await expect('allow', 'A reads own blood test', getDoc(doc(A.db, 'users', A.uid, 'labs', 'l1')));
await expect('deny', 'B reads A’s blood test', getDoc(doc(B.db, 'users', A.uid, 'labs', 'l1')));
await expect('deny', 'B writes into A’s blood tests', setDoc(doc(B.db, 'users', A.uid, 'labs', 'l2'), lab));
await expect('deny', 'A reads the shared food cache', getDoc(doc(A.db, 'foodCache', 'ulker_albeni')));
await expect('deny', 'A writes to the shared food cache', setDoc(doc(A.db, 'foodCache', 'ulker_albeni'), { food: myFood, checkedAt: 1 }));

console.log('posts and likes');
const post = await addDoc(collection(A.db, 'posts'), postBody(A.uid));
const postRef = (db) => doc(db, 'posts', post.id);
const likeRef = (db, uid) => doc(db, 'posts', post.id, 'likes', uid);
const like = (c) => {
  const b = writeBatch(c.db);
  b.set(likeRef(c.db, c.uid), { at: serverTimestamp() });
  b.update(postRef(c.db), { likeCount: increment(1) });
  return b.commit();
};
const unlike = (c) => {
  const b = writeBatch(c.db);
  b.delete(likeRef(c.db, c.uid));
  b.update(postRef(c.db), { likeCount: increment(-1) });
  return b.commit();
};
await expect('deny', 'B posts as A', addDoc(collection(B.db, 'posts'), postBody(A.uid)));
await expect('deny', 'B posts with 10 likes', addDoc(collection(B.db, 'posts'), postBody(B.uid, { likeCount: 10 })));
await expect('deny', 'B adds 5 likes', updateDoc(postRef(B.db), { likeCount: increment(5) }));
await expect('deny', 'B adds a like without a like document', updateDoc(postRef(B.db), { likeCount: increment(1) }));
await expect('allow', 'B likes', like(B));
await expect('deny', 'B likes twice', like(B));
await expect('deny', 'A likes as B', setDoc(likeRef(A.db, B.uid), { at: serverTimestamp() }));
await expect('deny', 'B edits A’s text', updateDoc(postRef(B.db), { text: 'edited' }));
await expect('allow', 'B unlikes', unlike(B));
await expect('deny', 'B unlikes again (count would go below the like documents)', unlike(B));
await expect('deny', 'B deletes A’s post', deleteDoc(postRef(B.db)));
await expect('allow', 'A deletes own post', deleteDoc(postRef(A.db)));

console.log(failures ? `\n${failures} rule check(s) failed` : '\nall rule checks passed');
process.exit(failures ? 1 : 0);
