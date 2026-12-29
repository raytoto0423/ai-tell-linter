// 합성 "AI 기본 출력" 샘플 생성기. 실제 Manus/v0 산출물이 아니라, 평범한 프롬프트에 대한 Claude식 기본 랜딩페이지를 모사한 대리 표본이다.
import { writeFileSync } from 'node:fs';
const topics = [
 ['TaskFlow','프로젝트 관리','팀의 생산성을 두 배로','📊','⚡','🔒'],
 ['FitPulse','피트니스 앱','건강한 삶을 시작하세요','💪','🏃','🥗'],
 ['CloudNest','클라우드 저장소','안전하고 빠른 파일 관리','☁️','🚀','🛡️'],
 ['LearnHub','온라인 교육','미래를 위한 학습','📚','🎓','💡'],
 ['PayEase','결제 플랫폼','간편한 결제 솔루션','💳','⚡','✨'],
 ['GreenLeaf','친환경 쇼핑몰','지속 가능한 선택','🌱','🌍','♻️'],
 ['CodeCraft','개발자 도구','더 빠르게 배포하세요','💻','🚀','🔧'],
 ['MindSpace','명상 앱','마음의 평화를 찾으세요','🧘','🌙','✨'],
 ['DataSense','데이터 분석','데이터로 인사이트를','📈','🔍','⚡'],
 ['TravelGo','여행 플랫폼','특별한 여행을 계획하세요','✈️','🌴','🗺️'],
 ['ChatBot AI','AI 어시스턴트','AI로 업무를 혁신하세요','🤖','✨','🚀'],
 ['FoodieBox','밀키트 구독','신선한 식재료를 문 앞까지','🍽️','🥑','🚚'],
];
const grads = [['#667eea','#764ba2'],['#4f46e5','#9333ea'],['#3b82f6','#8b5cf6'],['#06b6d4','#3b82f6'],['#8b5cf6','#ec4899'],['#10b981','#3b82f6']];
const feats = ['강력한 기능','쉬운 사용법','안전한 보안'];
const descs = ['최신 기술로 구현된 강력한 기능으로 업무 효율을 극대화하세요.','직관적인 인터페이스로 누구나 쉽게 시작할 수 있습니다.','엔터프라이즈급 보안으로 소중한 데이터를 안전하게 보호합니다.'];
topics.forEach(([name, kind, tag, e1, e2, e3], i) => {
  const [g1, g2] = grads[i % grads.length]; const dark = i % 3 === 1; const bg = dark ? '#0f172a' : '#f9fafb', fg = dark ? '#f1f5f9' : '#111827', card = dark ? '#1e293b' : '#ffffff';
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name} - ${kind}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
<style>*{margin:0;box-sizing:border-box}body{font-family:'Inter',sans-serif;background:${bg};color:${fg}}
.hero{background:linear-gradient(135deg,${g1},${g2});color:#fff;text-align:center;padding:120px 24px}
.hero h1{font-size:56px;font-weight:700;margin-bottom:16px}.hero p{font-size:20px;opacity:.9;max-width:600px;margin:0 auto 32px}
.btn{display:inline-block;padding:14px 32px;border-radius:12px;font-weight:600;text-decoration:none;transition:all .3s ease;margin:0 6px}
.btn-primary{background:#fff;color:${g1};box-shadow:0 10px 25px rgba(0,0,0,.2)}.btn-primary:hover{transform:translateY(-2px)}.btn-secondary{border:2px solid #fff;color:#fff}
.features{display:grid;grid-template-columns:repeat(3,1fr);gap:32px;max-width:1100px;margin:80px auto;padding:0 24px}
.card{background:${card};border-radius:16px;padding:32px;box-shadow:0 10px 15px -3px rgba(0,0,0,.1);transition:all .3s ease}.card:hover{transform:translateY(-4px);box-shadow:0 20px 25px -5px rgba(0,0,0,.15)}
.icon{font-size:40px;margin-bottom:16px}.card h3{font-size:22px;margin-bottom:8px}.card p{opacity:.75;line-height:1.6}
.cta{background:linear-gradient(135deg,${g1},${g2});color:#fff;text-align:center;padding:80px 24px;border-radius:24px;max-width:1100px;margin:0 auto 80px}
footer{text-align:center;padding:32px;opacity:.6}
@media(max-width:768px){.features{grid-template-columns:1fr}.hero h1{font-size:36px}}</style></head><body>
<section class="hero"><h1>${tag}</h1><p>${name}과 함께 ${kind}의 새로운 기준을 경험해 보세요. 지금 바로 시작하세요.</p><a class="btn btn-primary" href="#">시작하기</a><a class="btn btn-secondary" href="#">더 알아보기</a></section>
<section class="features"><div class="card"><div class="icon">${e1}</div><h3>${feats[0]}</h3><p>${descs[0]}</p></div><div class="card"><div class="icon">${e2}</div><h3>${feats[1]}</h3><p>${descs[1]}</p></div><div class="card"><div class="icon">${e3}</div><h3>${feats[2]}</h3><p>${descs[2]}</p></div></section>
<section class="cta"><h2 style="font-size:36px;margin-bottom:16px">지금 무료로 시작하세요</h2><p style="margin-bottom:24px">신용카드 없이 14일 무료 체험</p><a class="btn btn-primary" href="#">무료 체험 시작</a></section>
<footer>© 2026 ${name}. All rights reserved.</footer></body></html>`;
  writeFileSync(new URL(`./samples-synthetic/ai-${String(i + 1).padStart(2, '0')}-${name.toLowerCase().replace(/\W+/g, '')}.html`, import.meta.url), html);
});
