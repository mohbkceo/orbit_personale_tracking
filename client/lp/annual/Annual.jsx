import React from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronLeft,
  Mic,
  Paperclip,
  Smile,
  Wifi,
  Signal,
  BatteryFull,
  RotateCcw,
} from 'lucide-react';

function Mark({ size = 36 }) {
  return <img src="/src/marketing/assets/orbit-mark.webp" alt="" width={size} height={size} />;
}

function Telegram() {
  return (
    <svg className="telegram" aria-hidden="true" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="16" fill="#209fdf" />
      <path
        fill="white"
        d="M6.7 15.6 24 8.8q1.8-.6 1.4 1.7l-2.7 13q-.3 1.6-2 .7l-6-4.3q-1-.8.1-1.8l6.2-6q.5-.6-.3-.2l-8.8 5.7q-.8.6-1.9.2l-3.4-1q-1.6-.6.1-1.2"
      />
    </svg>
  );
}

function Time({ sent, children }) {
  return (
    <time dir="ltr">
      {children}
      {sent && <CheckCheck aria-hidden="true" />}
    </time>
  );
}

function ChatHeader() {
  return (
    <div className="chat-head" dir="ltr">
      <ChevronLeft aria-hidden="true" />
      <span>
        <b>Orbit</b>
        <small>تليغرام</small>
      </span>
      <Mark />
    </div>
  );
}

function Request() {
  return (
    <>
      ذكرني غدوة على <bdi>09:00</bdi> نعيّط لكريم
    </>
  );
}

function Device() {
  return (
    <div className="visual" aria-hidden="true">
      <div className="device">
        <img
          className="hand"
          src="/annual/phone-640.webp"
          width="640"
          height="960"
          srcSet="/annual/phone-360.webp 360w, /annual/phone-640.webp 640w, /annual/phone-960.webp 960w"
          sizes="(max-width: 760px) 65vw, (max-width: 1100px) 34vw, 460px"
          fetchPriority="high"
          alt=""
        />
        <div className="screen">
          <div className="status" dir="ltr">
            <b>9:00</b>
            <i />
            <span>
              <Signal />
              <Wifi />
              <BatteryFull />
            </span>
          </div>
          <ChatHeader />
          <div className="thread">
            <small className="day">البارح</small>
            <div className="bubble sent">
              <Request />
              <Time sent>20:15</Time>
            </div>
            <div className="bubble">
              ✓ تمت جدولة التذكير
              <br />
              <b>نعيّط لكريم</b>
              <br />
              السبت، 6 جوان 09:00 <Time>20:15</Time>
            </div>
            <small className="day">اليوم</small>
            <div className="bubble">
              🔔 نعيّط لكريم<Time>09:00</Time>
            </div>
            <div className="mini-actions">
              <span>✓ تم</span>
              <span>⏰ لاحقًا</span>
            </div>
          </div>
          <div className="composer" dir="ltr">
            <Paperclip />
            <span>
              مساج <Smile />
            </span>
            <Mic />
          </div>
        </div>
      </div>
      <div className="float outgoing">
        <Request />
        <Time sent>20:15</Time>
      </div>
      <div className="float reminder">
        <div className="avatar">
          <Mark size={42} />
          <Telegram />
        </div>
        <div>
          <b dir="ltr">Orbit</b>
          <strong>🔔 نعيّط لكريم</strong>
        </div>
        <Time>09:00</Time>
      </div>
    </div>
  );
}

function Conversation() {
  return (
    <div className="chat" role="group" aria-label="مثال على محادثة في تليغرام">
      <ChatHeader />
      <div className="thread">
        <small className="day">البارح</small>
        <div className="bubble sent">
          <Request />
          <Time sent>20:15</Time>
        </div>
        <div className="bubble">
          ✓ تمت جدولة التذكير
          <br />
          <b>نعيّط لكريم</b>
          <br />
          السبت، 6 جوان <bdi>09:00</bdi>
          <Time>20:15</Time>
        </div>
        <small className="day">اليوم</small>
        <div className="bubble alert">
          <b>🔔 نعيّط لكريم</b>
          <Time>09:00</Time>
          <div className="actions">
            <button type="button" data-demo="done">
              ✓ تم
            </button>
            <button type="button" data-demo="later">
              ⏰ لاحقًا
            </button>
          </div>
          <div className="actions" id="delay" hidden>
            <button type="button" data-demo="30">
              30 دقيقة
            </button>
            <button type="button" data-demo="120">
              ساعتان
            </button>
          </div>
          <div className="actions" id="result" hidden>
            <span role="status" />
            <button type="button" aria-label="عاود المثال" data-demo="reset">
              <RotateCcw size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Price() {
  return (
    <div className="price">
      <strong>
        <bdi dir="ltr">2,500</bdi> دج
      </strong>{' '}
      / العام
    </div>
  );
}

function Purchase({ placement }) {
  return (
    <div className="purchase">
      <button type="button" className="cta" data-buy={placement}>
        <span>
          {placement === 'final' ? (
            <>
              كمّل للدفع — <bdi dir="ltr">2,500</bdi> دج
            </>
          ) : (
            'اشترك الآن'
          )}
        </span>
        <ArrowLeft aria-hidden="true" />
      </button>
      <span className="notice" role="status" />
    </div>
  );
}

export default function Annual() {
  return (
    <React.Fragment>
      <main>
        <section className="hero">
          <div className="brand" dir="ltr">
            <Mark size={46} />
            Orbit
          </div>
          <div className="intro">
            <h1>
              نظّم نهارك كامل
              <br />
              <span>بمساج واحد.</span>
            </h1>
            <p>
              مع <bdi>Orbit</bdi>، ما تحتاجش تتنقّل بين بزاف تطبيقات. تبعث واش عندك تدير في{' '}
              <span className="messenger">
                <Telegram /> تليغرام،
              </span>{' '}
              وهو يسجّلك مهامك ويفكّرك في وقتها.
            </p>
          </div>
          <Device />
          <div className="offer">
            <Price />
            <Purchase placement="hero" />
            <small>اشتراك لمدة 12 شهر</small>
          </div>
        </section>
        <section className="how">
          <div className="explain">
            <h2>
              كيفاش يخدم <bdi>Orbit</bdi>؟
            </h2>
            <p>
              تليغرام تطبيق للمراسلة، كيما واتساب. تربط حسابك بـ <bdi>Orbit</bdi> مرة وحدة، ومن
              بعدها تبعثلو مساج كيما تهدر مع صاحبك.
            </p>
          </div>
          <Conversation />
          <ul>
            <li>
              <Check />
              تعرف واش عندك تدير اليوم.
            </li>
            <li>
              <Check />
              تتفكّر مهامك في وقتها.
            </li>
            <li>
              <Check />
              تتابع واش كمّلت من نفس المحادثة.
            </li>
          </ul>
        </section>
        <section className="closing">
          <h2>ابدأ تنظّم نهارك من اليوم.</h2>
          <div className="bill">
            <h3>
              <bdi>Orbit</bdi> — اشتراك سنوي
            </h3>
            <strong>
              <bdi dir="ltr">2,500</bdi> دج
            </strong>
            <p>تخلّص العام كامل دفعة وحدة، حوالي 7 دج في اليوم.</p>
            <p>
              لازمك تليغرام. كي يتأكّد الدفع، يتفعّل اشتراكك وتربط تليغرام من إعدادات{' '}
              <bdi>Orbit</bdi>.
            </p>
            <Purchase placement="final" />
            <small id="provider"></small>
          </div>
          <footer>
            <details>
              <summary>شروط الاشتراك</summary>الدفع لعام كامل. إذا عندك اشتراك، العام يزيد من نهار
              يوفى اشتراكك الحالي.
            </details>
            <details>
              <summary>الخصوصية</summary>تستعمل Orbit معلومات الحساب باش تفعّل الاشتراك وتربط
              تليغرام.
              <label hidden>
                <input id="measurement" type="checkbox" /> نسمح لـ Orbit تقيس الزيارات والاشتراكات
              </label>
            </details>
            <a id="support" hidden>
              الدعم
            </a>
          </footer>
        </section>
      </main>
      <aside className="sticky" hidden>
        <Price />
        <Purchase placement="sticky" />
      </aside>
      <noscript>فعّل JavaScript باش تقدر تشترك.</noscript>
    </React.Fragment>
  );
}
