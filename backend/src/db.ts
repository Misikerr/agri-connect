import mongoose, { type ClientSession } from 'mongoose';
import { config } from './config.js';

let supportsTransactions = false;

/** Connect to MongoDB and detect whether multi-document transactions are supported. */
export async function connectDatabase() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(config.MONGODB_URI);

  try {
    const hello = await mongoose.connection.db?.admin().command({ hello: 1 });
    supportsTransactions = Boolean(hello && (hello.setName || hello.msg === 'isdbgrid'));
  } catch {
    supportsTransactions = false;
  }

  console.info(`Connected to MongoDB (${supportsTransactions ? 'replica set / transactions enabled' : 'standalone mode'})`);
}

/** Return Mongoose write options with the active session when transactions are enabled. */
export function withSession(session?: ClientSession): { session?: ClientSession } {
  return session ? { session } : {};
}

/** Run work inside a MongoDB transaction on replica sets, or directly on standalone MongoDB. */
export async function runInTransaction<T>(work: (session: ClientSession | undefined) => Promise<T>): Promise<T> {
  if (!supportsTransactions) {
    return work(undefined);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
