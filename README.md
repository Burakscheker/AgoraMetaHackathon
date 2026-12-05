# HealthOps

**Simulate before you change.** HealthOps lets you test a habit change against your own sleep and day data before you commit to it. You ask "what if I stop coffee at 14:00?" and see two futures side by side, current you and changed you, as honest ranges instead of single numbers.

Meta Hackathon 2026 · Case A2, Health and wellbeing. Habits only: no drugs, no doses, no diagnosis.

## Run the demo

Open `demo/index.html` in any modern browser. It is a single self-contained file with no build step and no server.

- **Overview** (`#top`): the story, a quick what-if demo, the reality check for bad days, and a shareable "Future me" card.
- **Lab** (`#lab`): the dashboard. Sliders set the changed arm, the current arm is the persona's own 30-night average.

The demo runs on a synthetic persona ("Ece, 26"). No real health data is used.

## What the lab simulates

| Panel | Model | Source |
| --- | --- | --- |
| Caffeine in the body | One-compartment oral PK, ka 4/h, Vd 0.6 L/kg, half-life 5 h (adjustable 2 to 10 h) | Nehlig, Pharmacological Reviews, 2018 |
| Caffeine and sleep | Effective sleep pressure S − 0.011·C (assumed size) | Drake et al., J Clin Sleep Med, 2013 |
| Sleep pressure and body clock | Two-process model, τr 18.2 h, τd 4.2 h, H0 0.67, L0 0.17, amplitude 0.12 | Borbély, 1982; Daan, Beersma and Borbély, Am J Physiol, 1984 |
| Evening screens, morning light | Clock delay and advance (assumed sizes) | Chang et al., PNAS, 2015; Khalsa et al., J Physiol, 2003 |
| Focus and energy | Three-process alertness with sleep inertia | Åkerstedt and Folkard, Chronobiology International, 1997 |
| Recovery | Rolling sleep debt, resting heart rate, HRV (assumed sizes) | Direction from sleep-restriction studies |
| Experiment | Two arms × 14 nights with nightly noise, Welch 95% interval, Cohen's d | Standard n-of-1 analysis |

Links marked "assumed" use our own calibration: the direction comes from the literature, the size is a demo estimate. The quick demo on the overview page uses a conjugate Normal Bayesian update (literature prior down-weighted with a power prior a0 = 0.3, plus a regression on the persona's 30 nights) and draws 400 posterior samples. Not medical advice.

## Architecture

An orchestrator routes each question through specialist agents:

1. **Intake**: turns the free-text question into a structured intervention (lever, new value, horizon).
2. **Data**: cleans the nightly logs and fits the personal regression.
3. **Evidence**: retrieves a literature prior and checks every quote verbatim against its source.
4. **Simulation**: deterministic Bayesian and physiological models in code. The language model never produces the numbers.
5. **Safety and explainer**: refuses drug, dose and diagnosis questions and explains results as ranges.

## Model Usage

- **Model:** Meta Muse Glimmer 30B (open weights, Apache 2.0).
- **Role in the product:** the orchestrator, intake (question parsing), evidence retrieval and quote checking, and the plain-language explainer.
- **What it does not do:** it does not compute any number. Every figure comes from the code models listed above.
- **In this demo:** no live model call is made. The question box uses a small rule-based parser in the browser in place of the intake agent, so the demo runs offline and gives the same result every time.

## Repository layout

```
README.md        this file
demo/index.html  overview site and lab dashboard, one self-contained file
```
