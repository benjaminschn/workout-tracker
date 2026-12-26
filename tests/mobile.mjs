import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const url = "http://127.0.0.1:4173/";
try {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err));
  page.setDefaultTimeout(5000);
  const button = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  const tap = (name) => button(name).tap();
  await page.goto(url);
  await tap("Start custom");
  await tap("Add exercise");
  await page.getByPlaceholder("e.g. Bench Press").fill("Bench Press");
  await tap("Add to workout");
  await tap("Increase load");
  await tap("Warm up");
  await page.getByText("Equipment, notes & superset").tap();
  await page.getByLabel("Primary muscle").fill("Chest");
  await tap("Complete set 1");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.context().setOffline(true);
  await page.reload();
  await button("Undo set 1").waitFor();
  await tap("Finish workout");
  await tap("Undo finish");
  await tap("Finish workout");
  await tap("Done");
  await tap("History");
  await tap("Calendar & sessions");
  await page.locator("details.coach summary").first().tap();
  await tap("Edit sets");
  await page.getByLabel("Reps", { exact: true }).first().fill("11");
  await tap("Save corrections");
  await page.getByText(/11 @/).first().waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await tap("Settings");
  const download = page.waitForEvent("download");
  await tap(/Export JSON/);
  const path = await (await download).path();
  page.once("dialog", (d) => d.accept());
  await page.locator("input[type=file]").setInputFiles(path);
  await page.getByText("Backup restored successfully.").waitFor();
  await page.context().setOffline(false);
  const remote = "https://sync.example.invalid/workout.json";
  let data = null;
  await page.route(remote, async (route) => {
    const req = route.request();
    if (req.method() === "PUT") {
      if (data) {
        assert.equal(req.headers()["if-match"], '"saved"');
        return route.fulfill({
          status: 412,
          headers: { "access-control-allow-origin": "*" },
        });
      }
      assert.equal(req.headers()["if-none-match"], "*");
      data = req.postData();
    }
    await route.fulfill({
      status: data ? 200 : 404,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-expose-headers": "ETag",
        etag: data ? '"saved"' : '"error-page"',
      },
      body: data ?? "",
    });
  });
  await page.getByText("Manual cloud sync").tap();
  await page.getByLabel("Private file URL").fill(remote);
  page.once("dialog", (d) => d.accept());
  await tap("Upload");
  await page.getByText("Snapshot uploaded.").waitFor();
  assert.equal(JSON.parse(data).workouts.length, 1);
  page.once("dialog", (d) => d.accept());
  await tap("Upload");
  await page.getByText(/Sync failed/).waitFor();
  const dialog = page.waitForEvent("dialog");
  await tap("Download");
  await (await dialog).dismiss();
  await tap("Templates");
  await tap("+ New template");
  for (const name of ["Bench Press", "Back Squat"]) {
    await page.getByPlaceholder("e.g. Back Squat").fill(name);
    await tap("Add");
  }
  await tap("Start workout");
  await page.getByText("Equipment, notes & superset").tap();
  await page.getByLabel("Alternate with").selectOption({ label: "Back Squat" });
  await tap("Complete set 1");
  await page.getByRole("heading", { name: "Back Squat" }).waitFor();
  await tap("Complete set 1");
  await page.getByRole("heading", { name: "Bench Press" }).waitFor();
  await page.locator(".rest-timer").waitFor();
  await tap("Overview");
  await page.getByRole("dialog").getByText("Finish workout").tap();
  await tap("Done");
  await page.addInitScript(() => {
    indexedDB.open = () => {
      throw Error("Unavailable");
    };
  });
  await page.reload();
  await button("Retry storage").waitFor();
  assert.deepEqual(errors, []);
  console.log("Mobile offline, recovery, logging, editing and restore passed");
} finally {
  await browser.close();
}
