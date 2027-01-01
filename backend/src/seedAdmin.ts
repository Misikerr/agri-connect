import bcrypt from 'bcryptjs';
import { connectDatabase } from './db.js';
import { User } from './models/User.js';

const phoneNumber = process.env.ADMIN_PHONE;
const password = process.env.ADMIN_PASSWORD;
const fullName = process.env.ADMIN_NAME ?? 'Agri Connect Administrator';

if (!phoneNumber || !password || password.length < 12) {
  throw new Error('Set ADMIN_PHONE and ADMIN_PASSWORD (at least 12 characters) in the environment before seeding an administrator.');
}

await connectDatabase();
const existing = await User.findOne({ phoneNumber }).select('role');
if (existing && existing.role !== 'admin') {
  throw new Error('The configured administrator phone number belongs to a non-admin account. Choose a different ADMIN_PHONE.');
}
const passwordHash = await bcrypt.hash(password, 12);
await User.findOneAndUpdate({ phoneNumber, role: 'admin' }, { fullName, phoneNumber, passwordHash, role: 'admin', accountStatus: 'verified' }, { upsert: true, new: true, runValidators: true });
console.info('Administrator account created or updated. Credentials were not printed.');
process.exit(0);
