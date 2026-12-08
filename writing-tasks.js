const writingTasks = [
  ["remote-work", "Работа из дома", "Some people believe that employees should be allowed to work from home whenever possible. Others think working in an office is more effective. Discuss both views and give your own opinion."],
  ["public-transport", "Общественный транспорт", "Governments should spend more money on public transport than on building new roads. To what extent do you agree or disagree?"],
  ["university-cost", "Стоимость образования", "Some people argue that university education should be free for everyone. Others think students should pay for their studies. Discuss both views and give your own opinion."],
  ["food-waste", "Пищевые отходы", "In many countries, large amounts of food are thrown away. What are the main causes of this problem, and what measures could reduce it?"],
  ["online-learning", "Учёба онлайн", "An increasing number of students choose online courses instead of attending classes in person. Do the advantages of this development outweigh the disadvantages?"],
  ["public-parks", "Городские парки", "Many cities are replacing green spaces with new buildings. Why is this happening? What effects might this have on people who live in these cities?"]
];

const writingCriteria = [
  ["task", "Ответ на задание", { position: "Ясность позиции", development: "Развитие аргумента", coverage: "Полнота ответа" }],
  ["coherence", "Связность", { structure: "Структура абзаца", linking: "Связь между мыслями" }],
  ["vocabulary", "Лексика", { wordChoice: "Точность слов и выражений", repetition: "Повторы", spelling: "Орфография" }],
  ["grammar", "Грамматика", { agreement: "Согласование и формы глаголов", articles: "Артикли и определители", sentence: "Построение предложения", punctuation: "Пунктуация" }]
];

if (typeof module !== "undefined") module.exports = { writingTasks, writingCriteria };
