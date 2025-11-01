import puppeteer from "puppeteer";
import puppeteerExtra from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { createWorker } from "tesseract.js";

// Stealth 플러그인 사용하여 봇 탐지 우회
puppeteerExtra.use(StealthPlugin());

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class WebCrawler {
  constructor() {
    // 결과 저장 디렉토리
    this.outputDir = path.join(__dirname, "../data");
    this.ensureOutputDir();
    this.browser = null;
    this.cookies = null;
  }

  // 쿠키 로드 (파일 또는 환경 변수에서)
  async loadCookies() {
    if (this.cookies) {
      return this.cookies;
    }

    // 1. 쿠키 파일에서 로드 시도
    const cookieFile = path.join(__dirname, "../cookies.json");
    try {
      const cookieData = await fs.readFile(cookieFile, "utf-8");
      this.cookies = JSON.parse(cookieData);
      console.log(
        `✅ 쿠키 로드 완료: ${cookieFile} (${this.cookies.length}개)`
      );
      return this.cookies;
    } catch (error) {
      // 파일이 없거나 읽기 실패
    }

    // 2. 환경 변수에서 쿠키 문자열로 로드 시도
    const cookieString = process.env.TWITTER_COOKIES;
    if (cookieString) {
      try {
        this.cookies = JSON.parse(cookieString);
        console.log(`✅ 쿠키 로드 완료: 환경 변수 (${this.cookies.length}개)`);
        return this.cookies;
      } catch (error) {
        console.error("⚠️  환경 변수 쿠키 파싱 실패:", error.message);
      }
    }

    return null;
  }

  async ensureOutputDir() {
    try {
      await fs.mkdir(this.outputDir, { recursive: true });
    } catch (error) {
      console.error("출력 디렉토리 생성 실패:", error);
    }
  }

  async initBrowser() {
    if (!this.browser) {
      // puppeteer-extra를 사용하여 더 강력한 봇 탐지 우회
      this.browser = await puppeteerExtra.launch({
        headless: "new",
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
          "--disable-blink-features=AutomationControlled",
          "--disable-features=IsolateOrigins,site-per-process",
          "--disable-web-security",
          "--window-size=1920,1080",
        ],
        ignoreHTTPSErrors: true,
      });
    }
    return this.browser;
  }

  async closeBrowser() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  async crawl(urls = null) {
    // URL이 인자로 전달되지 않으면 환경 변수에서 가져오기
    const targetUrls = urls || this.getUrls();

    if (targetUrls.length === 0) {
      throw new Error(
        "크롤링할 URL이 없습니다. URL을 인자로 전달하거나 환경 변수에서 TARGET_URLS를 설정하세요."
      );
    }

    await this.initBrowser();
    const results = [];

    try {
      for (const url of targetUrls) {
        console.log(`📸 스크린샷 촬영 중: ${url}`);
        const filepath = await this.captureScreenshot(url);
        const result = { url, filepath };

        // OCR 옵션이 활성화되어 있으면 텍스트 추출
        if (process.env.ENABLE_OCR === "true") {
          console.log(`🔍 OCR 처리 중: ${filepath}`);
          const text = await this.extractTextFromImage(filepath);
          const textFilepath = await this.saveText(text, filepath);
          result.textFilepath = textFilepath;
          result.text = text;
          console.log(`✅ 텍스트 추출 완료: ${textFilepath}`);
        }

        results.push(result);
        console.log(`✅ 저장 완료: ${filepath}`);
      }

      return results;
    } catch (error) {
      throw new Error(`크롤링 실패: ${error.message}`);
    }
  }

  getUrls() {
    // 환경 변수에서 URL 목록 가져오기 (쉼표로 구분)
    const urlsEnv = process.env.TARGET_URLS || process.env.TARGET_URL;

    if (!urlsEnv) {
      return [];
    }

    // 단일 URL 또는 여러 URL (쉼표로 구분)
    return urlsEnv
      .split(",")
      .map((url) => url.trim())
      .filter((url) => url.length > 0);
  }

  async captureScreenshot(url) {
    const page = await this.browser.newPage();

    try {
      // 쿠키 로드 및 설정
      const cookies = await this.loadCookies();
      if (cookies && cookies.length > 0) {
        // 쿠키를 설정하기 전에 도메인에 먼저 접속해야 함
        const urlObj = new URL(url);
        await page.goto(`${urlObj.protocol}//${urlObj.hostname}`, {
          waitUntil: "domcontentloaded",
          timeout: 10000,
        });

        // 쿠키 설정
        await page.setCookie(...cookies);
        console.log(`🍪 쿠키 설정 완료: ${cookies.length}개`);
      }

      // User-Agent를 실제 브라우저로 설정 (봇 감지 방지)
      await page.setUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      );

      // 추가 헤더 설정
      await page.setExtraHTTPHeaders({
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        Connection: "keep-alive",
        "Upgrade-Insecure-Requests": "1",
      });

      // 자동화 감지 속성 제거
      await page.evaluateOnNewDocument(() => {
        // webdriver 속성 숨기기
        Object.defineProperty(navigator, "webdriver", {
          get: () => false,
        });

        // Chrome 속성 추가
        window.chrome = {
          runtime: {},
        };

        // Permissions API 수정
        const originalQuery = window.navigator.permissions.query;
        window.navigator.permissions.query = (parameters) =>
          parameters.name === "notifications"
            ? Promise.resolve({ state: Notification.permission })
            : originalQuery(parameters);

        // Plugins 추가
        Object.defineProperty(navigator, "plugins", {
          get: () => [1, 2, 3, 4, 5],
        });

        // Languages 추가
        Object.defineProperty(navigator, "languages", {
          get: () => ["en-US", "en", "ko"],
        });
      });

      // 뷰포트 설정 (선택사항)
      const viewportWidth = parseInt(process.env.VIEWPORT_WIDTH || "1920");
      const viewportHeight = parseInt(process.env.VIEWPORT_HEIGHT || "1080");
      await page.setViewport({
        width: viewportWidth,
        height: viewportHeight,
        deviceScaleFactor: 1,
      });

      // 페이지 로드 대기 옵션
      const waitUntil = process.env.WAIT_UNTIL || "networkidle2";
      const timeout = parseInt(process.env.PAGE_TIMEOUT || "60000"); // Twitter는 더 긴 대기 필요

      console.log(`🌐 페이지 로딩 중: ${url}`);

      // 페이지 이동 및 로드 대기
      await page.goto(url, {
        waitUntil: waitUntil,
        timeout: timeout,
      });

      // Twitter/X 특별 처리
      const isTwitter = url.includes("x.com") || url.includes("twitter.com");
      if (isTwitter) {
        console.log("🐦 Twitter/X 페이지 감지, 특별 처리 시작...");

        // 로그인 페이지나 차단 페이지 체크
        await page.waitForTimeout(3000); // 초기 로드 대기

        // 차단/에러 메시지 체크
        const hasError = await page.evaluate(() => {
          const errorTexts = [
            "something went wrong",
            "privacy related extension",
            "disable them and try again",
            "문제가 발생했습니다",
            "새로고침 해보세요",
          ];
          const bodyText = document.body.innerText.toLowerCase();
          return errorTexts.some((text) => bodyText.includes(text));
        });

        if (hasError) {
          console.log("⚠️  Twitter 차단 페이지 감지, 추가 대기 및 재시도...");
          await page.waitForTimeout(5000);

          // 페이지 새로고침 (1회)
          await page.reload({ waitUntil: "networkidle2", timeout: 60000 });
          await page.waitForTimeout(3000);
        }

        try {
          // 트위터 메인 콘텐츠 영역이 로드될 때까지 대기
          await Promise.race([
            page.waitForSelector(
              '[data-testid="primaryColumn"], article, [role="article"], main',
              {
                timeout: 15000,
              }
            ),
            page.waitForTimeout(8000), // 최소 8초 대기
          ]);
          console.log("✅ Twitter 콘텐츠 로드 완료");
        } catch (e) {
          console.log("⚠️  Twitter 콘텐츠 대기 시간 초과, 계속 진행...");
        }

        // 마우스 움직임 시뮬레이션 (더 자연스러운 행동)
        console.log("🖱️  인간 행동 시뮬레이션 중...");
        await this.simulateHumanBehavior(page);
      }

      // 스크롤을 통해 동적 콘텐츠 로드 유도
      console.log("📜 페이지 스크롤 중...");
      await this.scrollPage(page);
      console.log("✅ 스크롤 완료");

      // 추가 대기 시간 (JavaScript 렌더링 대기용)
      const waitTime = parseInt(process.env.WAIT_TIME || "3000"); // Twitter는 더 긴 대기
      if (waitTime > 0) {
        console.log(`⏳ 추가 렌더링 대기 중... (${waitTime}ms)`);
        await page.waitForTimeout(waitTime);
      }

      // 특정 요소만 캡처할지 결정
      // Twitter/X의 경우 기본값으로 메인 컬럼만 캡처 (환경 변수로 오버라이드 가능)
      let captureSelector = process.env.CAPTURE_SELECTOR;
      if (!captureSelector && isTwitter) {
        // Twitter 기본값: 메인 컬럼만 캡처
        captureSelector =
          process.env.TWITTER_CAPTURE_SELECTOR ||
          '[data-testid="primaryColumn"]';
      }

      // 파일명 생성
      const filename = this.generateFilename(url);
      const filepath = path.join(this.outputDir, filename);

      console.log(`📸 스크린샷 촬영 중...`);

      // 특정 요소만 캡처하는 경우
      if (captureSelector) {
        try {
          console.log(`🎯 요소 선택자로 캡처: ${captureSelector}`);
          const element = await page.$(captureSelector);

          if (!element) {
            console.log(`⚠️  선택자를 찾을 수 없습니다: ${captureSelector}`);
            console.log(`📄 전체 페이지로 캡처합니다...`);
            // 요소를 찾지 못하면 전체 페이지 캡처
            const fullPage = process.env.FULL_PAGE !== "false";
            await page.screenshot({
              path: filepath,
              fullPage: fullPage,
              type: "png",
            });
          } else {
            // 요소만 캡처
            await element.screenshot({
              path: filepath,
              type: "png",
            });
            console.log(`✅ 요소 캡처 완료`);
          }
        } catch (error) {
          console.log(
            `⚠️  요소 캡처 실패, 전체 페이지로 캡처: ${error.message}`
          );
          const fullPage = process.env.FULL_PAGE !== "false";
          await page.screenshot({
            path: filepath,
            fullPage: fullPage,
            type: "png",
          });
        }
      } else {
        // 전체 페이지 또는 뷰포트 캡처
        const fullPage = process.env.FULL_PAGE !== "false";
        await page.screenshot({
          path: filepath,
          fullPage: fullPage,
          type: "png",
        });
      }

      return filepath;
    } finally {
      await page.close();
    }
  }

  // 페이지 스크롤하여 동적 콘텐츠 로드
  async scrollPage(page) {
    try {
      // 천천히 스크롤 다운 (더 자연스러운 스크롤)
      // 타임아웃을 설정하여 무한 루프 방지
      await Promise.race([
        page.evaluate(async () => {
          return new Promise((resolve) => {
            let totalHeight = 0;
            const distance = 50 + Math.random() * 50; // 랜덤한 스크롤 거리
            let lastHeight = 0;
            let noChangeCount = 0;

            const timer = setInterval(() => {
              const scrollHeight = document.body.scrollHeight;
              const currentHeight = window.scrollY + window.innerHeight;

              // 스크롤 높이가 변하지 않으면 카운트 증가
              if (currentHeight === lastHeight) {
                noChangeCount++;
              } else {
                noChangeCount = 0;
              }
              lastHeight = currentHeight;

              // 변경 없음이 3회 연속이거나 전체 높이 도달 시 종료
              if (noChangeCount >= 3 || currentHeight >= scrollHeight) {
                clearInterval(timer);
                resolve();
                return;
              }

              window.scrollBy(0, distance);
              totalHeight += distance;

              // 최대 스크롤 높이 제한 (무한 스크롤 방지)
              if (totalHeight > scrollHeight * 2) {
                clearInterval(timer);
                resolve();
              }
            }, 150 + Math.random() * 100); // 랜덤한 대기 시간

            // 최대 10초 후 강제 종료
            setTimeout(() => {
              clearInterval(timer);
              resolve();
            }, 10000);
          });
        }),
        page.waitForTimeout(10000), // 최대 10초 대기
      ]);

      // 다시 맨 위로 스크롤 (부드럽게)
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      await page.waitForTimeout(1000);
    } catch (error) {
      // 스크롤 실패해도 계속 진행
      console.log("⚠️  스크롤 중 오류 (무시하고 계속):", error.message);
    }
  }

  // 인간처럼 행동 시뮬레이션
  async simulateHumanBehavior(page) {
    try {
      // 랜덤한 마우스 움직임
      await page.mouse.move(
        100 + Math.random() * 500,
        100 + Math.random() * 500,
        {
          steps: 10,
        }
      );
      await page.waitForTimeout(500 + Math.random() * 500);

      // 약간의 랜덤 스크롤
      await page.evaluate(() => {
        window.scrollBy(0, 50 + Math.random() * 100);
      });
      await page.waitForTimeout(300 + Math.random() * 300);
    } catch (error) {
      // 실패해도 계속 진행
      console.log(
        "⚠️  행동 시뮬레이션 중 오류 (무시하고 계속):",
        error.message
      );
    }
  }

  generateFilename(url) {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.replace(/\./g, "_");
      const pathname =
        urlObj.pathname
          .replace(/\//g, "_")
          .replace(/^_/, "")
          .replace(/_$/, "") || "index";
      const timestamp = new Date()
        .toISOString()
        .replace(/:/g, "-")
        .split(".")[0];

      // 파일명이 너무 길면 잘라내기
      const maxLength = 100;
      const safePathname =
        pathname.length > maxLength
          ? pathname.substring(0, maxLength)
          : pathname;

      return `${hostname}_${safePathname}_${timestamp}.png`;
    } catch (error) {
      // URL 파싱 실패 시 기본 파일명 사용
      const timestamp = new Date()
        .toISOString()
        .replace(/:/g, "-")
        .split(".")[0];
      const sanitized = url.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 50);
      return `screenshot_${sanitized}_${timestamp}.png`;
    }
  }

  // 여러 URL을 동시에 처리하는 메서드 (병렬 처리)
  async crawlMultiple(urls, parallel = 3) {
    await this.initBrowser();
    const results = [];

    try {
      // 병렬 처리 그룹으로 나누기
      for (let i = 0; i < urls.length; i += parallel) {
        const batch = urls.slice(i, i + parallel);
        const batchResults = await Promise.all(
          batch.map(async (url) => {
            try {
              console.log(`📸 스크린샷 촬영 중: ${url}`);
              const filepath = await this.captureScreenshot(url);
              console.log(`✅ 저장 완료: ${filepath}`);
              return { url, filepath, success: true };
            } catch (error) {
              console.error(`❌ 실패 (${url}):`, error.message);
              return {
                url,
                filepath: null,
                success: false,
                error: error.message,
              };
            }
          })
        );
        results.push(...batchResults);
      }

      return results;
    } catch (error) {
      throw new Error(`크롤링 실패: ${error.message}`);
    }
  }

  // OCR: 이미지에서 텍스트 추출
  async extractTextFromImage(imagePath, language = "eng") {
    // 언어 설정 (환경 변수 또는 기본값)
    const ocrLanguage = process.env.OCR_LANGUAGE || language;

    // tesseract.js v5.x에서는 createWorker에 언어를 직접 전달
    const worker = await createWorker(ocrLanguage);
    try {
      // OCR 설정 (선택사항)
      // osd (orientation and script detection) 관련 에러 방지를 위해
      // 페이지 세그먼테이션 모드를 명시적으로 설정
      await worker.setParameters({
        tessedit_pageseg_mode: "1", // 자동 페이지 세그먼테이션 (osd 없이)
      });

      const {
        data: { text },
      } = await worker.recognize(imagePath);

      await worker.terminate();
      return text.trim();
    } catch (error) {
      await worker.terminate();
      throw new Error(`OCR 실패: ${error.message}`);
    }
  }

  // 텍스트를 파일로 저장
  async saveText(text, imagePath) {
    try {
      // 이미지 파일명에서 확장자를 .txt로 변경
      const textPath = imagePath.replace(/\.(png|jpg|jpeg)$/i, ".txt");
      await fs.writeFile(textPath, text, "utf-8");
      return textPath;
    } catch (error) {
      throw new Error(`텍스트 파일 저장 실패: ${error.message}`);
    }
  }

  // 기존 PNG 파일에서 텍스트 추출 (독립 실행)
  async extractTextFromExistingImage(imagePath) {
    console.log(`🔍 OCR 처리 중: ${imagePath}`);
    const text = await this.extractTextFromImage(imagePath);
    const textFilepath = await this.saveText(text, imagePath);
    console.log(`✅ 텍스트 추출 완료: ${textFilepath}`);
    return { text, textFilepath };
  }
}
