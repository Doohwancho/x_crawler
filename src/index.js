import cron from "node-cron";
import dotenv from "dotenv";
import { WebCrawler } from "./crawler.js";

// 환경 변수 로드
dotenv.config();

// CLI 인자에서 URL 파싱
function parseCliUrls() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    return null;
  }

  // URL 인자들을 배열로 반환
  return args.filter((arg) => {
    // --로 시작하는 옵션은 제외
    if (arg.startsWith("--")) {
      return false;
    }
    // URL 형식인지 간단히 확인
    try {
      new URL(arg);
      return true;
    } catch {
      return false;
    }
  });
}

// CLI 모드: URL이 인자로 제공된 경우
async function runCliMode(urls) {
  console.log("🚀 웹페이지 스크린샷 크롤러 (CLI 모드)");
  console.log(`📋 대상 URL: ${urls.join(", ")}\n`);

  const crawler = new WebCrawler();
  const startTime = new Date();

  try {
    await crawler.crawl(urls);
    const endTime = new Date();
    const duration = ((endTime - startTime) / 1000).toFixed(2);
    console.log(`\n✅ 크롤링 완료: ${duration}초 소요`);
  } catch (error) {
    console.error("❌ 크롤링 오류:", error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await crawler.closeBrowser();
  }
}

class CrawlerScheduler {
  constructor() {
    this.crawler = new WebCrawler();
    this.isRunning = false;
  }

  async start() {
    console.log("🚀 웹페이지 스크린샷 크롤러 스케줄러 시작");

    // 즉시 한 번 실행
    await this.runCrawl();

    // Cron 표현식: 매 1시간마다 실행 (필요에 따라 수정 가능)
    // '0 * * * *' = 매 시간 정각
    // '*/30 * * * *' = 매 30분마다
    // '0 */6 * * *' = 6시간마다
    const cronSchedule = process.env.CRON_SCHEDULE || "0 * * * *";

    cron.schedule(cronSchedule, async () => {
      await this.runCrawl();
    });

    console.log(`⏰ 스케줄러 설정 완료: ${cronSchedule}`);
    console.log("📝 다음 실행 시간을 확인하려면 cron 표현식을 확인하세요");
  }

  async runCrawl() {
    if (this.isRunning) {
      console.log("⚠️  크롤링이 이미 실행 중입니다. 건너뜁니다.");
      return;
    }

    this.isRunning = true;
    const startTime = new Date();

    try {
      console.log(`\n📊 크롤링 시작: ${startTime.toISOString()}`);
      await this.crawler.crawl();
      const endTime = new Date();
      const duration = ((endTime - startTime) / 1000).toFixed(2);
      console.log(`✅ 크롤링 완료: ${duration}초 소요\n`);
    } catch (error) {
      console.error("❌ 크롤링 오류:", error.message);
      console.error(error.stack);
    } finally {
      this.isRunning = false;
      // 브라우저 정리 (선택사항 - 유지하면 다음 실행이 더 빠름)
      if (process.env.KEEP_BROWSER_OPEN !== "true") {
        await this.crawler.closeBrowser();
      }
    }
  }
}

// 메인 실행 로직
async function main() {
  const cliUrls = parseCliUrls();

  // CLI 모드: URL이 인자로 제공된 경우
  if (cliUrls && cliUrls.length > 0) {
    await runCliMode(cliUrls);
    return;
  }

  // 스케줄러 모드: 환경 변수 또는 기본 설정 사용
  const scheduler = new CrawlerScheduler();
  scheduler.start().catch(console.error);

  // Graceful shutdown
  process.on("SIGINT", async () => {
    console.log("\n👋 크롤러 종료 중...");
    await scheduler.crawler.closeBrowser();
    process.exit(0);
  });
}

// 애플리케이션 시작
main().catch(console.error);
