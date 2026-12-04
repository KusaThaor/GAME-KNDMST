/** Nối các handler với Firestore thật. Unit test không import file này (nó kéo firebase-admin). */
import { firestoreStore, serverBuild, serverEnvironment } from './firestore.js';
import type { Deps } from './http.js';

export function liveDeps(): Deps & { serverBuild: string } {
  const environment = serverEnvironment();
  return { environment, serverBuild: serverBuild(), store: () => firestoreStore(environment) };
}
