// Each entry lists the YouTube video ID, its teacher or channel, and its focus.
const academyLessonVideos = {
  be: [
    ["LH57BAO9K88", "engVid", "Глагол to be"],
    ["7be7NQKbV3M", "engVid", "There is и there are"]
  ],
  questions: [["LOw5h0_oUEM", "engVid", "Do, does, did в вопросах и отрицаниях"]],
  articles: [["3zJQoQLCeNo", "engVid", "Артикли a, an и the"]],
  countable: [
    ["YsagocS1wGo", "engVid", "Исчисляемые и неисчисляемые существительные"],
    ["6GT51x1VtAs", "Gill · engVid", "Few, a few, little и a little"]
  ],
  pronouns: [
    ["R43MuLhW1MU", "Arnel’s Everyday English", "Местоимения подлежащего и дополнения"],
    ["ZyhKi0pRwEw", "Rebecca · engVid", "Притяжательные формы my и mine"]
  ],
  prepositions: [
    ["3957TbatjPg", "engVid", "Предлоги места at, on и in"],
    ["32vMzgr8dUM", "Rebecca · engVid", "Практика at, on и in"]
  ],
  comparison: [["cpQbmdKkNFs", "engVid", "Сравнительная и превосходная степени"]],
  adverbs: [["CtV77aDVM4U", "engVid", "Место наречий частоты в предложении"]],

  "present-simple": [["Z19NAX_gWxI", "Rebecca · engVid", "Present Simple"]],
  "present-continuous": [["w04YVmJR4w4", "Rebecca · engVid", "Present Continuous"]],
  "present-perfect": [["vd0yESrQMs0", "Rebecca · engVid", "Present Perfect"]],
  "present-perfect-cont": [["FVmVP9CCRcU", "Rebecca · engVid", "Present Perfect Continuous"]],
  "past-simple": [["dmJrYbDjxQY", "Rebecca · engVid", "Past Simple"]],
  "past-continuous": [["bTWa5M4UMO8", "Rebecca · engVid", "Past Continuous"]],
  "past-perfect": [["XLIea-a-wE0", "Rebecca · engVid", "Past Perfect"]],
  "past-perfect-cont": [["NJ5MtHkcEJE", "Rebecca · engVid", "Past Perfect Continuous"]],
  "future-simple": [["tri7u632AaA", "Rebecca · engVid", "Future Simple с will"]],
  "future-continuous": [["H5UD03yKfVI", "Rebecca · engVid", "Future Continuous"]],
  "future-perfect": [["JBmsega_fgE", "Rebecca · engVid", "Future Perfect"]],
  "future-perfect-cont": [["3GY1pPj-Yuw", "Rebecca · engVid", "Future Perfect Continuous"]],
  "future-choices": [
    ["VX95vEL-OdU", "Rebecca · engVid", "Выбор между will и going to"],
    ["VZH0le_xkHw", "Rebecca · engVid", "Going to и Present Continuous для планов"]
  ],
  "past-habits": [["tN35Lqcpsuk", "engVid", "Прежние привычки с used to и would"]],

  ability: [["MCC3PFY1jDY", "engVid", "Способности с can, could и be able to"]],
  permission: [["FRZxuxjE_bM", "Rebecca · engVid", "Вежливые просьбы с can, could и may"]],
  obligation: [["viOLkYk1QAc", "engVid", "Обязанности и запреты с must и have to"]],
  advice: [["fMBHNI2Tyq8", "Oxford Online English", "Советы с should, ought to и had better"]],
  deduction: [["L8OTpz6AQWI", "engVid", "Вероятность и выводы на примере Шерлока Холмса"]],
  "past-modals": [["ySPCjZ5Ed60", "Talk Emma", "Should have, might have и must have"]],

  "zero-conditional": [["RGmKMInQZG8", "Georgie · BBC Learning English", "Zero Conditional"]],
  "first-conditional": [["kpDaqFQ1YCM", "Georgie · BBC Learning English", "First Conditional"]],
  "second-conditional": [["0bHeJbPkAHA", "Georgie · BBC Learning English", "Second Conditional"]],
  "third-conditional": [["pbm9IWNQmuM", "Georgie · BBC Learning English", "Third Conditional"]],
  "mixed-conditionals": [["hk1AvFgOsSo", "engVid", "Смешанные условные предложения"]],
  "wish-unless": [
    ["-vefS0B1DIY", "engVid", "Гипотезы и сожаления с I wish"],
    ["Or_Zm7QdSgc", "BBC Learning English", "Unless и as long as"]
  ],

  passive: [["fDnXWxXZekw", "engVid", "Активный и пассивный залог"]],
  reported: [["cgHZvDzi78U", "engVid", "Косвенная речь"]],
  relative: [["a_mFlafGyy8", "Oxford English Now", "Defining и non-defining relative clauses"]],
  gerunds: [
    ["DUeAkc4DgOU", "Arnel’s Everyday English", "Герундий и инфинитив"],
    ["iFkrX90BRjQ", "BBC Learning English", "Stop doing и stop to do"]
  ],
  causative: [["o0YOITIDdKY", "engVid", "Have и get something done"]],
  inversion: [["PnTmWFfUCuE", "English with Jennifer", "Инверсия после отрицательных наречий"]],
  participle: [["H8E5EF0IEN0", "BBC Learning English", "Обороты с причастиями"]],
  focus: [["P7dcdEoNA_E", "BBC Learning English", "Акцент с cleft sentences"]],
  subjunctive: [["Pt5Dbng7jpQ", "engVid", "Subjunctive после формальных рекомендаций"]],
  coordination: [
    ["WbeaSDAphQk", "Rebecca · engVid", "Причина с because и because of"],
    ["nTCdncZRPRk", "BBC Learning English", "Контраст с although, despite и in spite of"]
  ],
  hedging: [["kajoEOfT8w4", "EAP Foundation", "Осторожные выводы в академическом английском"]],

  collocations: [["lvKA9rH_WlU", "James · engVid", "Типичные сочетания с make и do"]],
  "academic-collocations": [["2r-eoymIUgw", "EAP Foundation", "Академические коллокации и примеры их употребления"]],
  phrasal: [["4wpjb5rvFZA", "engVid", "Фразовые глаголы и порядок слов"]],
  formation: [["o8bChjxy3lA", "Learn English with Cambridge", "Словообразование с суффиксами"]],
  register: [["PgwmAUJx248", "Emma · engVid", "Формальный и неформальный стиль письма"]]
};

if (typeof module !== "undefined") module.exports = academyLessonVideos;
