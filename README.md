# 글자박자

문구를 넣으면 분위기에 맞는 음악과 디자인을 추천하고, 음악의 BPM과 킥, 스네어에 맞춰 글자가 움직이는 영상을 만들어 MP4로 저장하는 웹 도구입니다.

접속 주소: https://gigahitz7.github.io/geulja-bakja/

## 기능

- 문구를 장면으로 나누고 어울리는 음악 3곡 추천
- 내 음악 넣기: BPM, 박자, 마디 첫 박, 킥, 스네어, 하이라이트 50초 분석
- 타이포그래피 움직임 17종, 디자인 10종, 화면 비율 3종(16:9, 9:16, 1:1)
- 내 사진 또는 추상 그래픽을 영상에 넣기
- 브라우저 안에서 1080p MP4 인코딩. 사진과 음악은 서버로 보내지 않습니다.

최신 크롬이나 엣지에서 여는 것을 권합니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `index.html`, `app.js` | 화면, 재생, MP4 내보내기 |
| `engine.js` | 박자에 맞춘 장면 구성과 한 프레임 그리기 |
| `moves.js` | 움직임 17종 |
| `themes.js` | 디자인 10종의 글꼴, 색, 움직임 성격 |
| `beat.js` | BPM과 비트 분석 |
| `graphics.js` | 추상 그래픽 |
| `tracks.json`, `audio/` | 기본 음악 10곡과 박자 정보 |

## 내 컴퓨터에서 실행

```
python3 -m http.server 8000
```

실행한 뒤 `http://localhost:8000`을 엽니다. 파일을 바로 더블클릭하면 동작하지 않습니다.

## 사용한 것

- 음악 10곡은 이 프로젝트를 위해 새로 만들었습니다. 악기 음색 일부는 FluidR3 GM(Frank Wen, MIT License)을 썼습니다.
- 글꼴: Pretendard, 본명조(Noto Serif KR), 함렛(Hahmlet). 모두 SIL Open Font License입니다.
- 영상 인코딩: [Mediabunny](https://mediabunny.dev)
