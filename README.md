# Räntesnurran

A Skolappar challenge app for åk 7–9 (pupils who want more than ordinary percentage tasks): compound
interest, saving over time, loans and the effective rate, inflation and purchasing power, percentages in
several steps and change factors. Plain HTML, CSS and JavaScript, no build step, no packages.

## Stations
Each station starts with a live model to explore and a prediction, shows a worked example, then six tasks
that climb from Nivå 1 (åk 7) to **Kluring** (gymnasiet). Two misses lower the level; hints come in three
steps (nudge, method, worked step); solving without hints gives an extra star; missed tasks come back once.

1. **Ränta på ränta** – savings model (start sum, deposit per year, rate, years; compare with simple interest).
2. **Procentkedjan** – a chain of change factors; reverse percentages; open goals with several routes.
3. **Lånet** – straight amortisation, yearly fee, effective rate (computed as the internal rate of return).
4. **Köpkraften** – an account against rising prices: real interest, real wage, doubling of prices.
5. **Sparplanen** – open challenges in the savings model (any setting that meets the goal is right; other routes are shown).
6. **Blandad utmaning** – eight mixed tasks.

## Lgr22
- MA.7-9.5.3 Procent och förändringsfaktor för att uttrycka förändring samt beräkningar med procent i vardagliga situationer och inom olika ämnesområden.
- MA.7-9.5.5 Funktioner och hur de används för att beskriva samband och förändring samt undersöka förändringstakt. Hur funktioner uttrycks i form av grafer, tabeller och funktionsuttryck.
- MA.7-9.6.3 Enkla matematiska modeller och hur de kan användas i olika situationer.
- SH.7-9.2.1 Hur hushållens, företagens, bankernas och det offentligas ekonomi hänger samman. Orsaker till förändringar i samhällsekonomin och vilka effekter de kan få.

## Simplifications (also in the teacher view)
Deposits are made at the start of each year and interest is added once a year. Loans have one payment a
year. All amounts in tasks are invented examples. The one real-world fact used: the Riksbank's inflation
target is 2 % a year.

## Files
`app.js` content (task generators, models, engine), `core.js` the starter's engine (unchanged),
`index.html`, `style.css`, `icon.svg`, `manifest.webmanifest`, `curriculum.json`, `card.png`.
Play data via `window.skolappar?.event(...)`: `round_start`, `level`, `hint`, `round_done`, `sound_off`.
