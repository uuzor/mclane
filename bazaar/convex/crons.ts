import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Deals carry their own end time; this keeps the table honest even if a client
// never comes back to read it.
crons.interval("expire finished deals", { minutes: 5 }, internal.deals.expire);

export default crons;
