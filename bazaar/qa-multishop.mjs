import { chromium } from "playwright";
const base = "https://work-1-lazqqodiucrqnouo.prod-runtime.all-hands.dev";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 120)); });
page.on("pageerror", (e) => errors.push("PAGEERROR " + String(e).slice(0, 120)));

await page.goto(`${base}/login?redirect=/seller`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2000);
await page.getByPlaceholder("you@example.com").fill("adeola@bazaar.test");
await page.getByPlaceholder("Password (8+ characters)").fill("bazaar-test-123");
await page.getByRole("button", { name: "Sign in", exact: true }).click();
await page.waitForURL((url) => url.pathname === "/seller", { timeout: 40000 });
await page.waitForTimeout(3000);

await page.goto(`${base}/seller/settings`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await page.getByRole("button", { name: /Add a shop/ }).click();
await page.waitForTimeout(500);
await page.getByLabel("New shop name").fill("Test Provisions");
await page.getByLabel("New shop neighbourhood").fill("Surulere");
await page.getByLabel("New shop address").fill("1 Test Road, Surulere");
await page.getByLabel("New shop blurb").fill("Water, drinks and snacks");
await page.getByLabel("New shop phone").fill("0807 123 0000");
await page.getByRole("button", { name: "Add shop", exact: true }).click();
await page.waitForTimeout(3500);
console.log("second shop listed:", (await page.innerText("body")).includes("Test Provisions"));

await page.goto(`${base}/seller`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
console.log("overview 2 shops:", (await page.innerText("body")).includes("2 shops"));
await page.screenshot({ path: "/tmp/multi-overview.png" });

await page.goto(`${base}/seller/catalog`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
const chips = await page.getByRole("button", { name: "Test Provisions" }).count();
console.log("catalog shop chip:", chips > 0, "| add-form shop select:", await page.getByLabel("Shop for the new item").count());
await page.getByRole("button", { name: "Test Provisions" }).first().click();
await page.waitForTimeout(800);
await page.getByLabel("New item name").fill("bottled water");
await page.getByLabel("New item price").fill("300");
await page.getByRole("button", { name: "Add", exact: true }).click();
await page.waitForTimeout(2500);
console.log("item added to 2nd shop:", (await page.innerText("body")).includes("bottled water"));
await page.screenshot({ path: "/tmp/multi-catalog.png" });

await page.goto(`${base}/seller/deals`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
console.log("deals shop select:", await page.getByLabel("Shop for this deal").count());
await page.getByLabel("Shop for this deal").selectOption({ label: "Test Provisions" });
await page.getByLabel("Deal title").fill("Cold drinks, hot price");
await page.getByRole("button", { name: /Publish deal/ }).click();
await page.waitForTimeout(2500);
const body = await page.innerText("body");
console.log("deal on 2nd shop:", body.includes("Cold drinks, hot price"), "| shop label:", body.includes("Test Provisions"));

await page.goto(`${base}/seller/requests`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
console.log("requests shop filter:", await page.getByLabel("Filter by shop").count());
await page.screenshot({ path: "/tmp/multi-requests.png" });

// clean up
await page.goto(`${base}/seller/settings`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
page.once("dialog", (d) => d.accept());
const cards = page.locator("section", { hasText: "Test Provisions" });
await cards.getByRole("button", { name: /Close shop/ }).click();
await page.waitForTimeout(3000);
console.log("cleanup done, shop gone:", !(await page.innerText("body")).includes("Test Provisions"));
console.log("errors:", errors.length ? errors.slice(0, 4) : "none");
await browser.close();
