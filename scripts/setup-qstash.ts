/* Run once after deploy:  APP_URL=https://your-app.vercel.app npx tsx scripts/setup-qstash.ts */
import { Client } from "@upstash/qstash";

const url = process.env.APP_URL, token = process.env.QSTASH_TOKEN;
if (!url || !token) throw new Error("Set APP_URL and QSTASH_TOKEN");
const c = new Client({ token });
// 19:00 IST = 13:30 UTC
c.schedules.create({ destination: `${url}/api/jobs/daily-digest`, cron: "30 13 * * *", retries: 3 })
  .then((r) => console.log("Schedule created:", r.scheduleId));
