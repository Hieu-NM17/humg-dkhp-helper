(function(){"use strict";var h;const c="humg-dkhp-helper-launcher-root";function a(){var e;try{return typeof chrome<"u"&&!!((e=chrome.runtime)!=null&&e.id)}catch{return!1}}function u(e){if(!a())return!1;try{const t=chrome.runtime.sendMessage(e);return t&&typeof t.catch=="function"&&t.catch(()=>{}),!0}catch{return!1}}function s(){return{currentUserRaw:sessionStorage.getItem("CURRENT_USER"),currentUserInfoRaw:sessionStorage.getItem("CURRENT_USER_INFO"),idpc:sessionStorage.getItem("idpc"),settingDangNhapRaw:sessionStorage.getItem("SettingDangNhap"),nganh:sessionStorage.getItem("nganh"),capturedAt:Date.now()}}let o=null;function l(){o!==null&&(window.clearInterval(o),o=null)}function i(){if(!a()){l();return}const e=s();e.currentUserRaw&&(u({type:"HUMG_SYNC_SESSION",snapshot:e})||l())}a()&&((h=chrome.runtime)!=null&&h.onMessage)&&chrome.runtime.onMessage.addListener((e,t,r)=>{try{if((e==null?void 0:e.type)==="HUMG_GET_SESSION")return r({snapshot:s()}),!0;if((e==null?void 0:e.type)==="HUMG_SET_CURRENT_USER"&&typeof e.currentUserRaw=="string")return sessionStorage.setItem("CURRENT_USER",e.currentUserRaw),r({ok:!0}),!0}catch{}return!1});function g(){if(document.getElementById(c))return;const e=document.createElement("div");e.id=c,e.style.all="initial",document.documentElement.appendChild(e);const t=e.attachShadow({mode:"open"}),r=document.createElement("style");r.textContent=`
    .humg-launcher-btn {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2147483630;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 10px 16px;
      border-radius: 0.5rem;
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: linear-gradient(180deg, #0d6efd 0%, #0b5ed7 100%);
      color: #ffffff;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
      box-shadow: 0 10px 24px rgba(13, 110, 253, 0.35);
      cursor: pointer;
      transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
    }
    .humg-launcher-btn:hover {
      background: linear-gradient(180deg, #0b5ed7 0%, #0a58ca 100%);
      transform: translateY(-1px);
      box-shadow: 0 12px 28px rgba(13, 110, 253, 0.45);
    }
    .humg-launcher-btn:active {
      transform: scale(0.98);
    }
    .humg-launcher-text {
      display: flex;
      flex-direction: column;
      text-align: left;
      line-height: 1.2;
    }
    .humg-launcher-title {
      font-size: 12.5px;
      font-weight: 700;
    }
    .humg-launcher-sub {
      font-size: 10.5px;
      color: rgba(255, 255, 255, 0.85);
      margin-top: 2px;
    }
  `,t.appendChild(r);const n=document.createElement("button");n.type="button",n.className="humg-launcher-btn",n.title="Mở tab riêng HUMG ĐKHP Thông Minh (không đè lên trang đào tạo)",n.innerHTML=`
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
      <line x1="16" y1="2" x2="16" y2="6"></line>
      <line x1="8" y1="2" x2="8" y2="6"></line>
      <line x1="3" y1="10" x2="21" y2="10"></line>
    </svg>
    <span class="humg-launcher-text">
      <span class="humg-launcher-title">Mở tab ĐKHP Thông Minh</span>
      <span class="humg-launcher-sub">Tab riêng · Live TKB · Canh slot</span>
    </span>
  `,n.addEventListener("click",()=>{if(!a()){const d=n.querySelector(".humg-launcher-sub");d&&(d.textContent="Extension vừa cập nhật — bấm F5 trang này!");return}const p=s();u({type:"HUMG_OPEN_WORKSPACE",snapshot:p})}),t.appendChild(n),i(),o=window.setInterval(i,5e3),window.addEventListener("hashchange",i)}g()})();
