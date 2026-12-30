import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { annualReport } from '../analytics/annualReport.js';

const from = new Date(process.argv[2]);
const to = process.argv[3] ? new Date(process.argv[3]) : new Date();
if (!(from < to))
  throw new Error('Use node server/src/scripts/annualReport.js START_DATE [EXCLUSIVE_END_DATE]');
await connectDatabase();
try {
  console.log(JSON.stringify({ from, to, ...(await annualReport(from, to)) }));
} finally {
  await disconnectDatabase();
}
