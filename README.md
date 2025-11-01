# what 
x.com OCR crawler

# idea 
봇이 아닌, 최대한 인간의 행동패턴을 모사하여 크롤링하는 방법

1. screen capture (text to image)
2. OCR (image to text)
3. llm으로 데이터 정제


# how 
## commandline
```
# download packages
npm i

# create .env file 
cp env.example .env

# get auth-cookies 
# 수동 X 로그인 -> 쿠키들이 cookies.json에 쌓인다. 
npm run get-cookies

# crawling
node src/index.js https://x.com/search\?q\=%EC%95%84%EC%9D%B4%EC%98%A8\&src\=typed_query\&f\=live

# OCR (image to text)
npm run ocr data/x_com_search_2025-11-01T10-07-09.png
```


## .env 파일 
- `CRON_SCHEDULE`: 실행 스케줄 (기본값: `"0 * * * *"` - 매 시간 정각)
- `VIEWPORT_WIDTH`: 뷰포트 너비 (기본값: `1920`)
- `VIEWPORT_HEIGHT`: 뷰포트 높이 (기본값: `1080`)
- `WAIT_UNTIL`: 페이지 로드 대기 옵션 (기본값: `"networkidle2"`)
  - `load` - 페이지 로드 이벤트 대기
  - `domcontentloaded` - DOMContentLoaded 이벤트 대기
  - `networkidle0` - 네트워크 연결이 0개까지 대기
  - `networkidle2` - 네트워크 연결이 2개 이하까지 대기
- `PAGE_TIMEOUT`: 페이지 타임아웃 (밀리초, 기본값: `30000`)
- `WAIT_TIME`: 추가 대기 시간 - JavaScript 렌더링 대기용 (밀리초, 기본값: `2000`)
- `FULL_PAGE`: 전체 페이지 캡처 여부 (기본값: `true`)
  - `true` - 스크롤 가능한 전체 페이지 캡처
  - `false` - 뷰포트만 캡처
- `KEEP_BROWSER_OPEN`: 브라우저 유지 여부 (기본값: `false`)
  - `true` - 크롤링 후 브라우저 유지 (다음 실행이 더 빠름)
  - `false` - 크롤링 후 브라우저 종료
- `ENABLE_OCR`: OCR 텍스트 추출 활성화 (기본값: `false`)
  - `true` - 스크린샷 캡처 후 자동으로 텍스트 추출
  - `false` - 스크린샷만 캡처
- `OCR_LANGUAGE`: OCR 언어 설정 (기본값: `"eng"`)
  - `eng` - 영어
  - `kor` - 한국어
  - `kor+eng` - 한국어+영어
  - `jpn` - 일본어
  - 기타 tesseract.js가 지원하는 언어 코드

### Cron 표현식 예시

- `0 * * * *` - 매 시간 정각
- `*/30 * * * *` - 매 30분마다
- `0 */6 * * *` - 6시간마다
- `0 9 * * *` - 매일 오전 9시
- `0 9,17 * * *` - 매일 오전 9시, 오후 5시
- `0 9 * * 1-5` - 평일 오전 9시

