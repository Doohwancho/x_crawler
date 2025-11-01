import puppeteerExtra from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Stealth 플러그인 사용
puppeteerExtra.use(StealthPlugin());

/**
 * Twitter/X 쿠키 추출 스크립트
 *
 * 사용 방법:
 * 1. 브라우저를 실행하여 x.com에 로그인
 * 2. 쿠키를 추출하여 cookies.json 파일로 저장
 *
 * 실행: node src/get-cookies.js
 */

async function extractCookies() {
  console.log("🚀 Twitter/X 쿠키 추출 도구");
  console.log("=".repeat(50));
  console.log("📋 사용 방법:");
  console.log("1. 브라우저가 자동으로 열립니다");
  console.log("2. x.com 또는 twitter.com에 수동으로 로그인하세요");
  console.log("3. 로그인 후 아무 페이지나 열어두세요");
  console.log("4. 10초 후 자동으로 쿠키를 추출합니다");
  console.log("=".repeat(50));

  const browser = await puppeteerExtra.launch({
    headless: false, // 브라우저를 보이게 실행
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-blink-features=AutomationControlled",
    ],
  });

  try {
    const page = await browser.newPage();

    // User-Agent 설정
    await page.setUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    );

    // x.com 로그인 페이지로 이동
    console.log("\n🌐 x.com 로그인 페이지로 이동 중...");
    await page.goto("https://x.com/i/flow/login", {
      waitUntil: "networkidle2",
      timeout: 30000,
    });

    console.log("\n⏳ 로그인을 완료하고 원하는 페이지로 이동한 후,");
    console.log("   이 터미널에서 Enter를 누르세요...");

    // 사용자가 Enter를 누를 때까지 대기
    await new Promise((resolve) => {
      process.stdin.once("data", () => {
        resolve();
      });
    });

    console.log("\n🍪 쿠키 추출 중...");

    // 현재 페이지의 모든 쿠키 추출
    const cookies = await page.cookies();

    // cookies.json 파일로 저장
    const cookieFile = path.join(__dirname, "../cookies.json");
    await fs.writeFile(cookieFile, JSON.stringify(cookies, null, 2), "utf-8");

    console.log(`\n✅ 쿠키 추출 완료!`);
    console.log(`📁 저장 위치: ${cookieFile}`);
    console.log(`📊 추출된 쿠키 수: ${cookies.length}개`);

    // 중요 쿠키 확인
    const importantCookies = cookies.filter((cookie) =>
      ["auth_token", "ct0", "twid", "kdt", "sessionid"].some((key) =>
        cookie.name.toLowerCase().includes(key.toLowerCase())
      )
    );

    if (importantCookies.length > 0) {
      console.log(`\n✅ 중요 쿠키 발견: ${importantCookies.length}개`);
      importantCookies.forEach((cookie) => {
        console.log(`   - ${cookie.name}`);
      });
    } else {
      console.log("\n⚠️  중요 쿠키가 감지되지 않았습니다.");
      console.log("   로그인이 제대로 되었는지 확인하세요.");
    }

    await browser.close();
    console.log("\n✅ 완료! 이제 크롤러를 실행할 수 있습니다.");
  } catch (error) {
    console.error("\n❌ 오류 발생:", error.message);
    await browser.close();
    process.exit(1);
  }
}

// 쿠키 추출 실행
extractCookies().catch(console.error);
