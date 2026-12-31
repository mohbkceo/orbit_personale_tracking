import React from 'react';
import {
  ArrowLeft,
  BellRing,
  MapPin,
  Layers,
  RotateCcw,
  Pause,
  Play,
  Send,
  Wallet,
  Target,
} from 'lucide-react';
function AnnualPrice() {
  return (
    <>
      <bdi dir="ltr" data-amount="items">
        …
      </bdi>{' '}
      دج
    </>
  );
}

function Offer({ placement }) {
  return (
    <>
      <div className="price">
        <strong>
          <AnnualPrice />
        </strong>{' '}
        / العام
      </div>
      <a className="cta" href="#checkout" data-buy={placement}>
        اشترك الآن <ArrowLeft />
      </a>
    </>
  );
}

function Device({ children, hero = false }) {
  return (
    <div className="device" aria-hidden="true">
      <img
        className="hand"
        src="/annual/phone-640.webp"
        width="1055"
        height="1491"
        srcSet="/annual/phone-360.webp 360w, /annual/phone-640.webp 640w, /annual/phone-960.webp 960w"
        sizes="(max-width: 760px) 75vw, (max-width: 1200px) 38vw, 450px"
        fetchPriority={hero ? 'high' : 'auto'}
        loading={hero ? 'eager' : 'lazy'}
        alt=""
      />
      <div className="screen">{children}</div>
    </div>
  );
}

function Dashboard() {
  return (
    <div className="art dashboard" aria-hidden="true">
      <Device hero>
        <img
          className="shot"
          src="/annual/overview-390.webp"
          width="390"
          height="844"
          srcSet="/annual/overview-390.webp 390w, /annual/overview-720.webp 720w"
          sizes="(max-width: 760px) 43vw, 258px"
          fetchPriority="high"
          alt=""
        />
      </Device>
      <div className="float goal">
        <span className="tile">
          <Target />
        </span>
        <div>
          تقدّم أهدافك<b dir="ltr">57%</b>
          <i />
        </div>
      </div>
      <div className="float spend">
        <span className="tile">
          <Wallet />
        </span>
        <div>
          مصاريفك
          <b>
            <bdi>151,650</bdi> دج
          </b>
        </div>
      </div>
      <div className="float stats">
        إحصائياتك
        <svg viewBox="0 0 104 38" fill="none">
          <path stroke="#dbd6f7" strokeDasharray="2 3" d="M1 9H103M1 24H103M1 37H103" />
          <path
            d="M1 32Q9 33 17 23T34 21T51 17T69 14T86 10L98 4"
            stroke="#7154d7"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="98" cy="4" r="4" fill="#7154d7" />
        </svg>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="hero">
      <div className="brand" dir="ltr">
        <img src="/src/marketing/assets/orbit-mark.webp" alt="" width="46" height="46" />
        Orbit
      </div>
      <div className="layout">
        <div className="intro">
          <h1>
            حياتك أسهل
            <br />
            مع منظم ومساعد
            <br />
            <em>شخصي خصيصا لك.</em>
          </h1>
          <p>
            مع <bdi>Orbit</bdi>، بلا بزاف تطبيقات. <strong>ميساج في تليغرام يكفي</strong> باش تسجّل
            مهامك وتتذكّرها في وقتها.
          </p>
        </div>
        <Dashboard />
        <div className="offer">
          <Offer placement="hero" />
          <small>اشتراك لمدة 12 شهر</small>
        </div>
      </div>
    </section>
  );
}

// Each layer uses only the relevant portion of the supplied iOS screenshot.
function Layer({ name, width, height }) {
  return (
    <img
      className={name}
      data-src={'/annual/' + name + '.webp'}
      alt=""
      width={width}
      height={height}
      loading="lazy"
    />
  );
}

function Telegram() {
  return (
    <section className="story telegram">
      <div className="layout">
        <div className="copy">
          <span className="badge">
            <Send />
            تليغرام
          </span>
          <h2>
            من ميساج
            <br />
            <em>لمهمّة في Orbit.</em>
          </h2>
          <p>
            تليغرام تطبيق للمراسلة كيما واتساب. تربطو بـ <bdi>Orbit</bdi> مرّة وحدة، وتبعثلو واش
            عندك تدير. تلقى المهمّة تسجّلت وحدها.
          </p>
          <button type="button" id="motion">
            <Pause />
            <Play />
            <RotateCcw />
            <span>إيقاف مؤقّت</span>
          </button>
        </div>
        <div className="art timeline" data-state="idle">
          <Device>
            <div className="chat">
              <Layer name="header" width={630} height={164} />
              <Layer name="actions" width={630} height={276} />
              <Layer name="compose" width={630} height={696} />
              <i className="tap" />
            </div>
            <div className="task-app">
              <Layer name="tasks" width={655} height={1005} />
              <Layer name="toolbar" width={655} height={272} />
            </div>
          </Device>
          <div className="transition" aria-hidden="true">
            <Layer name="sent" width={540} height={128} />
            <Layer name="reply" width={484} height={256} />
            <Layer name="reactions" width={577} height={74} />
            <span className="heart">❤️</span>
            <div className="row">
              <i />
              دراسة وتحليل بودكاست محمد ابو هدهود
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const eventViews = [
  ['following', 'فعاليات نتابعها', BellRing],
  ['wilayas', 'كل الولايات', MapPin],
  ['categories', 'كل المجالات', Layers],
];

function Events() {
  return (
    <section className="story events">
      <div className="layout">
        <div className="copy">
          <h2>
            في كل ولاية،
            <br />
            <em>وفي كل مجال.</em>
          </h2>
          <p>
            ستُذكّرك منصة <bdi>Orbit</bdi> بالفعاليات التي تتابعها في ولايتك؛ وهي وسيلة رائعة
            لمواصلة نموك وتطوير ذاتك! 😉
          </p>
          <div className="switch" role="group" aria-label="شاشات الفعاليات">
            {eventViews.map(([id, label, Icon], index) => (
              <button type="button" key={id} data-event={id} aria-pressed={index === 0}>
                <Icon />
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="art">
          <Device>
            {eventViews.map(([id], index) => (
              <img
                className="shot"
                key={id}
                data-view={id}
                data-active={index === 0}
                data-src={'/annual/' + id + '.webp'}
                loading="lazy"
                width="640"
                height="1385"
                alt=""
              />
            ))}
          </Device>
        </div>
      </div>
    </section>
  );
}

function Order() {
  return (
    <section className="closing" id="checkout" tabIndex="-1">
      <h2>
        ابدأ تنظّم نهارك <em>من اليوم.</em>
      </h2>
      <form className="bill" method="post">
        <div className="fields">
          <label>
            الاسم واللقب
            <input
              id="fullName"
              dir="auto"
              autoComplete="name"
              maxLength="100"
              required
              aria-describedby="name-error"
            />
            <small id="name-error" role="alert" />
          </label>
          <label>
            رقم الهاتف
            <input
              id="phone"
              dir="ltr"
              type="tel"
              autoComplete="tel"
              placeholder="0550 12 34 56"
              required
              maxLength="30"
              aria-describedby="phone-error"
            />
            <small id="phone-error" role="alert" />
          </label>
          <fieldset id="delivery" disabled hidden>
            <legend>توصيل بطاقة التفعيل</legend>
            <label>
              الولاية
              <select id="wilaya" required aria-describedby="wilaya-error" />
              <small id="wilaya-error" role="alert" />
            </label>
            <label>
              طريقة التوصيل
              <select id="method" required disabled aria-describedby="method-error" />
              <small id="method-error" role="alert" />
            </label>
            <label>
              البلدية
              <select id="commune" required disabled aria-describedby="commune-error" />
              <small id="commune-error" role="alert" />
            </label>
            <label hidden>
              مكتب الاستلام (اختياري)
              <select id="desk" disabled aria-describedby="desk-error" />
              <small id="desk-error" role="alert" />
            </label>
            <label hidden>
              <span id="address-label">العنوان</span>
              <input
                id="address"
                dir="auto"
                autoComplete="street-address"
                maxLength="300"
                aria-describedby="address-error"
                disabled
              />
              <small id="address-error" role="alert" />
            </label>
          </fieldset>
        </div>
        <div className="summary">
          <h3>
            <bdi>Orbit</bdi> — اشتراك سنوي
          </h3>
          <dl aria-live="polite">
            <div>
              <dt>12 شهر</dt>
              <dd>
                <AnnualPrice />
              </dd>
            </div>
            <div id="shipping-row" hidden>
              <dt>التوصيل</dt>
              <dd id="shipping-fee">—</dd>
            </div>
            <div>
              <dt>المجموع</dt>
              <dd id="order-total">—</dd>
            </div>
          </dl>
          <button className="cta" data-buy="final" type="submit" disabled>
            كمّل للاشتراك <ArrowLeft />
          </button>
          <small id="provider">سيتواصل معك الفريق بعد إتمام الطلب.</small>
          <p role="alert" id="notice" />
          <button id="retry" type="button" hidden>
            عاود جرّب
          </button>
          <p role="status" id="confirmation" tabIndex="-1" hidden />
        </div>
      </form>
      <footer>
        <details>
          <summary>شروط الاشتراك</summary>الدفع لعام كامل. إذا عندك اشتراك، العام يزيد من نهار يوفى
          اشتراكك الحالي.
        </details>
        <details>
          <summary>الخصوصية</summary>تستعمل Orbit اسمك ورقمك باش يتصل بيك الفريق ويأكّد طلبك. إذا
          طلبت بطاقة التفعيل، نشاركو معلومات التوصيل مع شركة التوصيل.
          <label>
            <input id="marketing" type="checkbox" /> نسمح بملفات تعريف الارتباط للإعلانات
          </label>
          <label hidden>
            <input id="measurement" type="checkbox" /> نسمح لـ Orbit تقيس الزيارات والاشتراكات
          </label>
        </details>
        <a id="support" hidden>
          الدعم
        </a>
      </footer>
    </section>
  );
}

export default function Annual() {
  return (
    <React.Fragment>
      <main>
        <Hero />
        <Telegram />
        <Events />
        <section className="statement">
          <h2>
            استمتع بحياة أكثر تنظيمًا وأسهل
            <br /> مع المساعد الذكي <em>Orbit.</em>
          </h2>
        </section>
        <Order />
      </main>
      <aside className="sticky" hidden>
        <Offer placement="sticky" />
      </aside>
      <noscript>فعّل JavaScript باش تقدر تشترك.</noscript>
    </React.Fragment>
  );
}
