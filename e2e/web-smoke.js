/**
 * End-to-end smoke test against the static web build.
 *
 *   npx expo export --platform web --output-dir dist-web
 *   python3 -m http.server 8765 -d dist-web &
 *   npm i -D playwright   (or use a globally installed one)
 *   BASE_URL=http://localhost:8765 node e2e/web-smoke.js
 *
 * Exits non-zero if any step fails. Screenshots go to e2e/screenshots/.
 */
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");

const BASE_URL = process.env.BASE_URL || "http://localhost:8765/";
const OUT = path.join(__dirname, "screenshots");
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const results = [];
  const errors = [];

  async function run(viewport, label) {
    const context = await browser.newContext({ viewport, locale: "tr-TR" });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`[${label}] pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") errors.push(`[${label}] console: ${m.text().slice(0, 200)}`); });
    // Web confirm dialogs: decline "Önce yedek al", accept everything else.
    page.on("dialog", (d) => (d.message().includes("Önce yedek al") ? d.dismiss() : d.accept()));

    const vis = (loc) => loc.locator("visible=true").first();
    const text = (s, exact = true) => vis(page.getByText(s, { exact }));
    const label_ = (s) => vis(page.getByLabel(s, { exact: true }));
    const click = async (loc) => { await loc.click({ timeout: 6000 }); await page.waitForTimeout(700); };
    const shot = (n) => page.screenshot({ path: path.join(OUT, `${label}-${n}.png`) });
    const step = async (name, fn) => {
      try { await fn(); results.push({ name: `[${label}] ${name}`, ok: true }); }
      catch (e) { results.push({ name: `[${label}] ${name}`, ok: false, err: e.message.split("\n")[0] }); await shot(`FAIL-${name.replace(/\W+/g, "_")}`); }
    };

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);

    await step("onboarding: skip intro", () => click(text("Atla")));
    await step("legal: terms page opens", async () => { await click(text("Kullanım Şartları")); await text("Garanti reddi").waitFor({ timeout: 4000 }); await click(text("Geri")); });
    await step("onboarding: start", () => click(text("Başlayalım")));
    await step("onboarding: welcome", () => click(text("Devam et")));
    await step("onboarding: profile", async () => { await vis(page.getByPlaceholder("Ad Soyad")).fill("Test Kullanıcı"); await click(text("Devam")); });
    await step("onboarding: goals", async () => { await click(text("Yeni bağlantılar kurmak")); await click(vis(page.getByText(/^Devam/))); });
    await step("onboarding: finish", () => click(text("Uygulamaya geç")));
    await step("home: empty state", () => text("İlk kişini ekle").waitFor({ timeout: 4000 }));
    await shot("01-home-empty");

    await step("add: open", () => click(text("Kişi ekle")));
    await step("add: validation on empty save", async () => { await click(text("Kişiyi Kaydet")); await text("Ad Soyad zorunlu.").waitFor({ timeout: 3000 }); });
    await shot("02-add-validation");
    await step("add: fill essentials", async () => {
      await vis(page.getByPlaceholder("Ahmet Yılmaz", { exact: true })).fill("Ahmet Yılmaz");
      await vis(page.getByPlaceholder("+90 5xx xxx xx xx")).fill("0532 111 22 33");
      await click(text("Arkadaş"));
      await click(text("1 ay önce"));
    });
    await step("add: save", () => click(text("Kişiyi Kaydet")));
    await step("home: dynamic due count", () => text("Görüşmek isteyebileceğin biri var").waitFor({ timeout: 4000 }));
    await step("home: bell badge label", () => label_("Hatırlatıcılar, 1 kişi").waitFor({ timeout: 3000 }));
    await shot("03-home-due");
    await step("hello: Merhaba de opens the message panel", async () => {
      await click(text("Merhaba de"));
      await text("Mesajını hazırla").waitFor({ timeout: 3000 });
      await text("Ahmet Yılmaz").waitFor({ timeout: 3000 });
      // Empty message: both actions are off.
      const copyBtn = vis(page.getByRole("button", { name: "Kopyala" }));
      if (!(await copyBtn.isDisabled())) throw new Error("Kopyala should be disabled while empty");
      await vis(page.getByRole("button", { name: "WhatsApp’ta aç" })).waitFor({ timeout: 3000 });
    });
    await step("hello: suggestion fills the editable field, edits are kept", async () => {
      const field = label_("Mesaj");
      await click(vis(page.getByText(/^(Merhaba|Selam) Ahmet/)));
      const first = await field.inputValue();
      if (!/^(Merhaba|Selam) Ahmet/.test(first)) throw new Error(`field: ${first}`);
      await field.fill(first + " Görüşelim.");
      // Picking the other suggestion asks first; the web confirm is accepted by the handler.
      let asked = false;
      page.once("dialog", () => { asked = true; });
      await click(vis(page.getByText(/^(Merhaba|Selam) Ahmet/).nth(1)));
      if (!asked) throw new Error("hand-edited draft was replaced without asking");
      await click(text("Kendi mesajımı yaz"));
      if ((await field.inputValue()) !== "") throw new Error("own message should start empty");
      await field.fill("Selam Ahmet, nasılsın?");
    });
    await step("hello: copy shows feedback and logs nothing", async () => {
      await click(vis(page.getByRole("button", { name: "Kopyala" })));
      await text("Mesaj kopyalandı").waitFor({ timeout: 3000 });
    });
    await shot("03b-hello");
    await step("hello: draft comes back for the same person", async () => {
      await click(page.getByLabel("Kapat", { exact: true }).locator("visible=true").last());
      await click(text("Merhaba de"));
      if ((await label_("Mesaj").inputValue()) !== "Selam Ahmet, nasılsın?") throw new Error("draft lost");
      await click(page.getByLabel("Kapat", { exact: true }).locator("visible=true").last());
      // Copying (or WhatsApp) is not a logged catch-up.
      await text("Görüşmek isteyebileceğin biri var").waitFor({ timeout: 3000 });
      await label_("Hatırlatıcılar, 1 kişi").waitFor({ timeout: 3000 });
    });
    await step("home: bond tree card and how-it-grows sheet", async () => {
      await click(vis(page.getByLabel(/^Bağ ağacın: /)));
      await text("Bağ ağacın nasıl büyür?").waitFor({ timeout: 3000 });
      await click(text("Tamam"));
    });

    await step("log: Görüştüm from Today card", async () => {
      await click(label_("Ahmet Yılmaz ile görüştüm"));
      await click(text("Arama"));
      await label_("Görüşme notu").fill("Kahve içtik");
      await click(label_("Görüşmeyi kaydet"));
    });
    await step("log: undo toast shown", () => text("Geri al").waitFor({ timeout: 5000 }));
    await shot("04-undo-toast");
    await step("log: undo restores due state", async () => { await click(text("Geri al")); await text("Görüşmek isteyebileceğin biri var").waitFor({ timeout: 4000 }); });
    await step("next step: no prompt for an undone moment", async () => {
      await page.waitForTimeout(1200);
      if (await page.getByText("Bir sonraki adım ne?", { exact: true }).locator("visible=true").count()) throw new Error("next-step prompt shown after undo");
    });
    await step("log: log again", async () => {
      await click(label_("Ahmet Yılmaz ile görüştüm"));
      await label_("Görüşme notu").fill("Kahve içtik");
      await click(label_("Görüşmeyi kaydet"));
      await text("Bugün her şey yolunda ✓").waitFor({ timeout: 4000 });
    });
    await step("next step: asked after logging, saved for tomorrow", async () => {
      await text("Bir sonraki adım ne?").waitFor({ timeout: 5000 });
      await label_("Sıradaki adım").fill("Teklif için ara");
      await click(vis(page.getByRole("radio", { name: "Yarın" })));
      await click(vis(page.getByRole("button", { name: "Kaydet" })));
      await text("Sıradaki adım kaydedildi").waitFor({ timeout: 3000 });
    });
    await shot("05-home-done");

    await step("add: duplicate warning then save", async () => {
      await click(label_("Kişiler"));
      await click(label_("Kişi ekle"));
      await vis(page.getByPlaceholder("Ahmet Yılmaz", { exact: true })).fill("Ahmet Yılmaz");
      await click(text("Mentor"));
      await click(text("Kişiyi Kaydet"));
      await page.waitForTimeout(800);
    });
    await step("people: two contacts listed", async () => { await click(label_("Kişiler")); await text("2 kişi").waitFor({ timeout: 4000 }); });
    await step("people: quick filter Zamanı gelen", async () => {
      await click(text("Zamanı gelen"));
      await text("Eşleşen kişi bulunamadı").waitFor({ timeout: 3000 });
      await click(text("Filtreleri temizle"));
      await text("2 kişi").waitFor({ timeout: 3000 });
    });
    await step("people: filter panel counts and applies", async () => {
      await click(label_("Filtreler"));
      // Grup is one collapsed row; the summary reads "Tümü" until something is picked.
      await click(label_("Grup: Tümü"));
      await click(vis(page.getByRole("checkbox", { name: "Mentor" })));
      await label_("Grup: Mentor").waitFor({ timeout: 3000 });
      // Collapsing and reopening keeps the choice.
      await click(label_("Grup: Mentor"));
      await click(label_("Grup: Mentor"));
      await vis(page.getByRole("checkbox", { name: "Mentor", checked: true })).waitFor({ timeout: 3000 });
      await click(text("1 kişiyi göster"));
      await label_("Filtreler, 1 etkin").waitFor({ timeout: 3000 });
      await click(label_("Filtreler, 1 etkin"));
      await click(text("Temizle"));
      await label_("Grup: Tümü").waitFor({ timeout: 3000 });
      await click(text("2 kişiyi göster"));
    });
    await step("people: search", async () => { await label_("Kişi ara").fill("zzz"); await text("Eşleşen kişi bulunamadı").waitFor({ timeout: 3000 }); await click(vis(page.getByText("Aramayı temizle", { exact: true }))); });
    await shot("06-people");

    await step("detail: history shows note", async () => {
      await click(vis(page.getByLabel(/^Ahmet Yılmaz, Arkadaş/)));
      await vis(page.getByText(/Kahve içtik/)).waitFor({ timeout: 4000 });
      // The next step set after logging shows on the person's page, with a frequency tag.
      await text("Teklif için ara").waitFor({ timeout: 3000 });
      await vis(page.getByLabel(/^Görüşme sıklığı: /)).waitFor({ timeout: 3000 });
    });
    await shot("07-detail");
    await step("detail: back", () => click(label_("Geri")));

    await step("detail: delete + undo", async () => {
      await click(vis(page.getByLabel(/^Ahmet Yılmaz, Mentor/)));
      await click(text("Düzenle"));
      await click(text("Sil"));
      await click(text("Evet, sil"));
      await text("Geri al").waitFor({ timeout: 3000 });
      await click(text("Geri al"));
      await text("2 kişi").waitFor({ timeout: 4000 });
    });

    await step("universe: map renders", async () => { await click(label_("Evren")); await label_("Sen, evrenin merkezi").waitFor({ timeout: 4000 }); });
    await shot("09-universe");
    await step("universe: opens straight to the map (no tabs)", async () => {
      if (await page.getByText("Bağ haritası", { exact: true }).locator("visible=true").count()) throw new Error("tab bar still shown");
    });
    await step("story: names hidden by default", async () => {
      await click(label_("Bu ayın hikâyesi"));
      await text("Bağlantı hikâyen").waitFor({ timeout: 4000 });
      if (await page.getByText(/En çok konuştuğun kişi/).locator("visible=true").count()) throw new Error("name shown without opt-in");
    });
    await shot("10-story");
    await step("story: close", () => click(label_("Kapat")));
    await step("shuffle: opens from Home", async () => {
      await click(label_("Ana Sayfa"));
      await click(label_("Başka birini göster"));
      await text("Bugün kimi hatırlayalım?").waitFor({ timeout: 4000 });
    });
    await shot("11-shuffle");
    await step("shuffle: close", () => click(label_("Kapat")));

    await step("profile: insights and settings link", async () => {
      await click(label_("Profil"));
      await text("İçgörüler").waitFor({ timeout: 3000 });
      await text("Yaklaşan görüşmeler").waitFor({ timeout: 3000 });
      await label_("2 kişi kayıtlı").waitFor({ timeout: 3000 });
      await text("Bağlantıların").waitFor({ timeout: 3000 });
      await text("Rozetler").waitFor({ timeout: 3000 });
      await text("Görüşme geçmişi").waitFor({ timeout: 3000 });
      // Purposes now live in Hesap ayarları, not on Profile.
      if (await page.getByText("Kullanım amaçların", { exact: true }).locator("visible=true").count()) throw new Error("purposes still on Profile");
    });
    await shot("13-profile");
    await step("settings: Profile → Hesap ayarları → purposes panel", async () => {
      await click(label_("Hesap ayarları"));
      await click(vis(page.getByLabel(/^Kullanım amaçların: /)));
      await vis(page.getByRole("checkbox", { name: "Yeni bağlantılar", checked: true })).waitFor({ timeout: 3000 });
      await shot("14-purposes");
      await click(text("Tamam"));
    });
    await step("settings: weekly goal → back", async () => {
      await text("Görünüm").waitFor({ timeout: 3000 });
      await label_("Titreşim").waitFor({ timeout: 3000 });
      if (await page.getByText("Onboarding'i tekrar göster").count()) throw new Error("intro replay row still present");
      await click(text("Haftalık hedef"));
      await click(text("5 kişi"));
      await label_("Haftalık hedef: 5 kişi").waitFor({ timeout: 3000 });
      await click(label_("Geri"));
      await text("İçgörüler").waitFor({ timeout: 3000 });
    });

    await step("privacy: open", async () => { await click(label_("Profil")); await click(label_("Hesap ayarları")); await click(text("Gizlilik ve Güvenlik")); await text("Tüm verileri sil").waitFor({ timeout: 3000 }); });
    await shot("08-privacy");
    await step("privacy: policy page", async () => { await click(text("Gizlilik Politikası")); await text("Rehber erişimi").waitFor({ timeout: 3000 }); await click(text("Geri")); });
    await step("privacy: wipe all data", async () => {
      await click(text("Tüm verileri sil"));
      await page.waitForTimeout(1500);
      const keys = await page.evaluate(() => Object.keys(localStorage));
      if (keys.includes("crm_contacts")) throw new Error("contacts still stored: " + keys.join(","));
      await text("Atla").waitFor({ timeout: 4000 });
    });
    await context.close();
  }

  await run({ width: 390, height: 844 }, "iphone14");

  // English UI: a browser in any non-Turkish locale gets English copy.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-US" });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`[en] pageerror: ${e.message}`));
    const vis = (loc) => loc.locator("visible=true").first();
    const text = (s) => vis(page.getByText(s, { exact: true }));
    const click = async (loc) => { await loc.click({ timeout: 6000 }); await page.waitForTimeout(700); };
    const step = async (name, fn) => {
      try { await fn(); results.push({ name: `[en] ${name}`, ok: true }); }
      catch (e) { results.push({ name: `[en] ${name}`, ok: false, err: e.message.split("\n")[0] }); await page.screenshot({ path: path.join(OUT, `en-FAIL-${name.replace(/\W+/g, "_")}.png`) }); }
    };
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    await step("onboarding in English", async () => { await vis(page.getByText(/Never lose/)).waitFor({ timeout: 4000 }); await click(text("Skip")); });
    await step("sign-up in English", async () => { await click(text("Let's begin")); await click(text("Continue")); });
    await step("profile step", async () => { await vis(page.getByPlaceholder("Full name")).fill("Test User"); await click(text("Continue")); });
    await step("goals step", async () => { await click(text("Make new connections")); await click(vis(page.getByText(/^Continue/))); });
    await step("finish", () => click(text("Go to the app")));
    await step("home empty state", () => text("Add your first person").waitFor({ timeout: 4000 }));
    await page.screenshot({ path: path.join(OUT, "en-01-home.png") });
    await step("add a person", async () => {
      await click(vis(page.getByText("Add person", { exact: true })));
      await vis(page.getByPlaceholder("Alex Morgan", { exact: true })).fill("Alex Morgan");
      await click(text("Friend"));
      await click(text("1 month ago"));
      await click(text("Save person"));
    });
    await step("warm home copy", () => text("There's someone you might love catching up with").waitFor({ timeout: 4000 }));
    await step("bond tree in English", () => text("Your bond tree").waitFor({ timeout: 4000 }));
    await page.screenshot({ path: path.join(OUT, "en-02-home-due.png") });
    await step("universe tab label", async () => { await click(vis(page.getByLabel("Universe", { exact: true }))); await vis(page.getByLabel("You, at the centre of your universe", { exact: true })).waitFor({ timeout: 4000 }); });
    await page.screenshot({ path: path.join(OUT, "en-03-universe.png") });
    await context.close();
  }

  // Dark mode: the phone's dark setting gives a dark app.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "tr-TR", colorScheme: "dark" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`[dark] pageerror: ${e.message}`));
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const bg = await page.evaluate(() => {
      let el = document.elementFromPoint(195, 760);
      while (el) {
        const c = getComputedStyle(el).backgroundColor;
        if (c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent") return c;
        el = el.parentElement;
      }
      return "none";
    });
    const rgb = (bg.match(/\d+/g) || []).slice(0, 3).map(Number);
    results.push({ name: `[dark] app background is dark (${bg})`, ok: rgb.length === 3 && rgb.reduce((a, b) => a + b, 0) < 150 });
    await page.screenshot({ path: path.join(OUT, "dark-01-first.png") });
    await ctx.close();
  }

  // Small-screen layout check (iPhone SE 1st gen size): home must render without errors.
  const small = await browser.newPage({ viewport: { width: 320, height: 568 } });
  await small.goto(BASE_URL, { waitUntil: "networkidle" });
  await small.waitForTimeout(1200);
  const overflow = await small.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  results.push({ name: "[se] no horizontal overflow on first screen", ok: !overflow });
  await small.screenshot({ path: path.join(OUT, "se-01-first.png") });
  await small.close();

  await browser.close();

  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.err ? "  — " + r.err : ""}`);
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} steps passed`);
  if (errors.length) console.log("Runtime errors:\n" + errors.join("\n"));
  process.exit(results.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
