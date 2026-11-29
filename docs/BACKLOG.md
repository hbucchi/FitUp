# Product Review & Backlog — Nutritionist & Sports Trainer Personas

*Evaluated against the Micenae (FitUp) codebase on 2026-11-29.*

This document captures an expert critique of Micenae from two complementary practitioner lenses — a **Registered Dietitian / Sports Nutritionist** and a **Strength & Conditioning Coach / Sports Trainer** — and organizes all resulting recommendations into a prioritized product backlog for future iterations.

---

## Persona 1: Registered Dietitian & Sports Nutritionist

### What Micenae Already Does Well
- **Reference-grade food databases:** Combining USDA FoodData Central (Foundation + SR Legacy) with Brazilian TACO 4ª ed. + IBGE household measures, plus database-only AI logging (`search_foods` / `regex_foods`), prevents the crowd-sourced macro drift that plagues most consumer apps.
- **Label OCR sanity check:** Verifying scanned/photographed nutrition labels with the 4/4/9 kcal equation (`src/agent/label.ts`) catches OCR and label rounding errors before they corrupt the diary.
- **Sound macro architecture:** Using Katch–McArdle BMR, lean-mass-scaled protein (`2.2 g/kg LBM` build/recomp, `2.6 g/kg LBM` cut), a hormonal fat floor (`≥ 0.6 g/kg`, `≥ 20–22%` kcal), fiber scaled to energy (`14 g / 1000 kcal`), and damped weight-trend regression (`src/domain/nutritionPlan.ts`) reflects current sports nutrition consensus.
- **Sane rate-of-change guardrails:** Protecting muscle by automatically adding calories when weight loss exceeds `1.2 %/week` and refusing to adjust targets when logging adherence is poor (`< 5/10` days or `> 10%` off target) avoids reactive yo-yo adjustments.

### Critiques & Gaps
1. **No dedicated Hydration / Fluid & Electrolyte Tracker:**
   - Water currently only appears as a passive `water` gram sum inside the collapsed `NutrientTable` (`src/domain/nutrients.ts`), yet `Wellbeing.tsx` literally advises *"more water, fibre and a walk help"* and `BowelSheet.tsx` advises *"drink fluids with salt"* for Bristol type 7.
   - Athletes need a fast, 1-tap fluid tracker (`+250 ml`, `+500 ml`) with a personalized baseline target (`~35 ml/kg` body weight + sweat-loss adjustment on training days), plus optional electrolyte/sodium awareness during endurance or hot-weather sessions.
2. **Static, Single-Day Micronutrient %DV Without Personalization:**
   - `NutrientTable` compares single-day intake against generic adult Daily Values. Single-day micronutrient snapshots are noisy (e.g., vitamin A or B12 varies wildly day to day), and generic %DV misses critical demographic and athletic needs: higher **iron** for menstruating female athletes, **calcium & vitamin D** for bone density, **omega-3 (EPA/DHA)**, **magnesium**, and **potassium/sodium** ratios.
   - A **7-day rolling micronutrient average** with sex/age-aware RDA + Upper Limit (UL) flags would be far more clinically useful.
3. **High Logging Friction for Repeat Meals & Recipes:**
   - Users eat the same breakfast, post-workout shake, or meal-prepped dish repeatedly. Currently there is no way to save multi-ingredient **Meals / Recipes** (with batch yield in servings or grams) or **Copy yesterday's meal** in one tap.
4. **No Peri-Workout Fueling or Endurance Intra-Workout Guidance:**
   - `Diary.tsx` has optional `pre-workout` and `post-workout` slots, and `nutritionPlan.ts` shifts `±6%` calories between training and rest days, but the app doesn't guide *when* or *what* to eat around a planned session (e.g., `1–4 g/kg` carbs 1–4 h pre-session, `0.3–0.4 g/kg` protein post-session, or `30–60 g/h` carbs for endurance sessions `> 60–75 min` in the Running, Swimming, and Football programs).
5. **Low Energy Availability (LEA / RED-S) & Female Athlete Safety:**
   - `kcalFloor` in `src/domain/nutritionPlan.ts` uses `max(bmr, 1500/1200)`. For a lean, high-volume endurance athlete, `BMR` can still result in Energy Availability `< 30 kcal/kg FFM/day` once exercise expenditure is subtracted (`(Intake - Exercise kcal) / FFM`), risking RED-S, hormonal disruption, and stress fractures.
   - No optional menstrual cycle tracking to contextualize normal luteal-phase water retention (which currently looks like a stalled cut in `weightSlope`), energy dips, or iron needs.
6. **Body-Fat Estimation Error Propagates Everywhere:**
   - Because Katch–McArdle BMR, protein targets, and FFMI progress all depend on `profile.bodyFatPct`, a user mis-estimating their body fat by 4–5% skews every downstream target. Adding a guided **US Navy tape-measurement estimator** (neck/waist/hip) and a **7-day moving average weight trend chart** in Profile would dramatically improve accuracy and reduce scale anxiety.
7. **Caffeine, Alcohol & Supplement Visibility:**
   - `docs/EVIDENCE.md` recommends **creatine monohydrate (3–5 g/day)**, yet there is no supplement tracker or reminder (habits can partially cover this, but a dedicated supplement log with dose/timing is cleaner).
   - `caffeine` is tracked in `nutrients.ts`, yet there is no daily cap warning (`> 400 mg/day` or `> 3–6 mg/kg`) or afternoon cutoff correlation with poor sleep in `Wellbeing`.
   - Alcohol calories (`7 kcal/g`) aren't separated in the macro breakdown, which can confuse users when `4P + 4C + 9F < kcal`.
8. **Dietary Preferences, Allergies & Food Exclusions:**
   - No profile setting for vegetarian, vegan, pescatarian, dairy-free, gluten-free, or food allergies — which would improve food search ranking and prevent the AI assistant from picking wrong variants (e.g., cow's milk vs. soy milk).

---

## Persona 2: Strength & Conditioning Coach / Sports Trainer

### What Micenae Already Does Well
- **Evidence-based hypertrophy & strength programming:** Weekly sets in the `10–20` range, `~2×/week` muscle frequency, undulating rep ranges (`6–8`, `8–12`, `10–15`), RIR ramp (`3 → 2 → 1`), and stretch-mediated exercise choices (`src/domain/programs.ts`) are genuinely well-constructed.
- **Sport-specific injury prevention:** Including Nordic hamstring curls, Copenhagen adductor planks, rotator-cuff work, and velocity-first power placement in Boxing, Football, Running, and Swimming programs shows strong S&C fundamentals.
- **Deterministic programs with adaptive week selection:** Keeping week structures deterministic while letting rules or the AI coach choose `standard / repeat / lighter / condensed / skip-deload` (`src/domain/weekly.ts`, `src/agent/review.ts`) prevents hallucinated junk workouts while still adapting to adherence, e1RM trends, sleep, soreness, and severe pain.

### Critiques & Gaps
1. **In-Session Workout UX Lacks Coaching Essentials:**
   - `Session.tsx` displays `rest 2:00 min` as static text — there is **no interactive rest timer** (countdown, audio/vibration alert, `+30s` / skip).
   - **Prescribed RIR isn't logged:** Programs prescribe `3 → 2 → 1 → 0 in reserve`, yet `StrengthSet` (`src/domain/types.ts`) only stores `{ reps, weightKg }`. Without logging actual **RIR or RPE** per set (or at least per exercise), neither the athlete nor the weekly coach can distinguish a sandbagged set from a max-effort grinder, or tell if strength plateaued due to fatigue vs. effort.
   - **No plate calculator** or quick-increment (`+2.5 kg` / `+5 kg`) buttons when logging sets on a phone in the gym.
2. **Double Progression Is Documented but Not Operationalized:**
   - `docs/EVIDENCE.md` states *"Double progression: when every set hits the top of the rep range at the target RIR, add weight"*, yet `Session.tsx` only shows `Last: 8×80, 8×80, 8×80` and copies the previous max weight. The app should actively compute and display a **Next-session target badge** (e.g., *"Hit 3×10 last time → try 82.5 kg today"* or *"Aim for 9+ reps at 80 kg"*).
3. **No Warm-Up / Ramp-Up Protocol:**
   - Sessions drop the athlete straight into working sets. Even though `docs/EVIDENCE.md` cites **FIFA 11+**, there is no dynamic warm-up checklist or automatic ramp-up set generator (e.g., `50% × 6`, `70% × 4`, `85% × 2`) for heavy compounds.
4. **No Exercise Swap / Equipment Substitution or Injury Modification:**
   - Real gyms get crowded, home gyms lack machines, and athletes get minor tweaks. Users need a 1-tap **Swap exercise** inside `Session.tsx` that offers biomechanically equivalent alternatives (same movement pattern + primary muscle group, filtered by available equipment).
5. **Pain & Injury Handling Is Too Coarse:**
   - Currently, any `pain` symptom rated `4–5` triggers a global `lighter` week (`src/domain/weekly.ts`), without distinguishing **acute joint/tendon pain** vs. **DOMS**, or scoping modifications to the affected body part (e.g., shoulder pain shouldn't force a deload on squats, and shouldn't clear someone for overhead pressing).
6. **Endurance & Sport Conditioning Lacks Load & Intensity Metrics:**
   - Running, Swimming, Boxing, and Football sessions only capture duration, optional distance, and a 3-tier `light / moderate / vigorous` tag. Missing:
     - **Session RPE (sRPE, 1–10)** × duration to compute **Acute:Chronic Workload Ratio (ACWR)** and catch sudden volume spikes before overuse injuries happen.
     - **Heart-rate zones (Zone 1–5)** / **pace per km (or /100 m for swimming)** and interval split logging.
7. **No Training Analytics & Muscle-Volume Dashboard:**
   - Users cannot see their **e1RM progression curves** per lift, **weekly hard sets per muscle group** (against MEV/MAV/MRV), or **weekly aerobic volume (min / km)** over time. All the data is in `trainingEntries`, just not visualized.
8. **Baseline Assessments ("Trials") Still Missing:**
   - `README.md` notes *"Trials: placeholder for the upcoming baseline assessments."* Adding structured baseline tests (e.g., 5RM/8RM strength benchmarks, Cooper 12-min run or 5 km time trial, plank/push-up/pull-up max, basic ankle/hip/shoulder mobility checks) would calibrate starting loads and measure real athletic progress beyond body composition.
9. **Inactivity Rank Drain Needs a Recovery / Vacation Pause:**
   - `src/domain/xp.ts` drains training points after 7 days without a logged workout. While gamification encourages consistency, penalizing an athlete who is sick, injured, or taking a planned recovery/vacation week can encourage unsafe training through injury. A **Rest / Injury Pause** toggle (capped per year or linked to logged symptoms) protects both adherence and safety.
10. **Exercise Form Cues & Technique Notes:**
    - Beginners and intermediate lifters benefit from 2–3 concise execution cues per exercise (e.g., *full stretch at bottom, controlled 2–3 s eccentric, brace before descending*) plus a per-exercise persistent note (seat height, pin number, grip width).

---

## Prioritized Product Backlog

> **Priority:** `P0` = High impact / foundational gap · `P1` = Strong value-add · `P2` = Nice-to-have / polish  
> **Effort:** `S` = 1–2 days · `M` = 3–5 days · `L` = 1–2 weeks

### Nutritionist Backlog

| ID | Status | Priority | Effort | Feature | Description & Key Acceptance Criteria |
|---|---|---|---|---|---|
| **N-01** | ✅ Done | P0 | S | **Hydration & Electrolyte Tracker** | Quick-add fluid widget (`+250 ml`, `+500 ml`, custom) on Diary & Wellbeing; daily target derived from body weight (`~35 ml/kg`) + training duration; optional sodium/electrolyte flag on long/hot sessions; synced to Firestore + AI assistant `log_water` tool. |
| **N-02** | ✅ Done | P0 | M | **Saved Meals, Recipes & Copy Yesterday** | Create reusable multi-ingredient recipes (total yield in servings or grams) and 1-tap *"Copy yesterday's [meal]"* in Diary to cut daily logging friction. |
| **N-03** | ✅ Done | P0 | M | **7-Day Micronutrient Averages & Personalized RDA/UL** | Add a 7-day average toggle in Nutrient Detail; adjust targets by sex & age (especially iron, calcium, vitamin D, magnesium, potassium) and highlight chronic shortfalls (<70% RDA) or upper-limit exceedances. |
| **N-04** | ✅ Done | P1 | S | **Body-Fat Estimator (US Navy Tape) & 7-Day Weight Trend Chart** | Add waist/neck/(hip) measurement logging + US Navy body-fat estimate in Profile, plus a smoothed 7-day rolling weight average chart alongside raw weigh-ins. |
| **N-05** | ✅ Done | P1 | S | **Low Energy Availability (LEA) Guardrail** | Compute Energy Availability `(Intake - Exercise kcal) / LBM` in `nutritionPlan.ts` and `review.ts`; warn and enforce a floor when EA drops below `30 kcal/kg FFM/day` to reduce RED-S risk. |
| **N-06** | ✅ Done | P1 | S | **Peri-Workout & Endurance Fueling Prompts** | On training days, surface contextual pre/post-workout macro tips (and `30–60 g/h` carb reminders for aerobic/sport sessions `> 60 min`) tied to the scheduled `PlannedSession`. |
| **N-07** | ✅ Done | P1 | S | **Caffeine Cutoff & Sleep Correlation + Alcohol Macro Clarity** | Flag daily caffeine `> 400 mg` or logged within 8 h of bedtime when sleep quality dips; display alcohol calories separately when `4P + 4C + 9F` differs from total `kcal`. |
| **N-08** | ✅ Done | P2 | M | **Optional Menstrual Cycle Context** | Opt-in cycle phase tracking in Wellbeing for female athletes to contextualize luteal-phase weight fluctuations in `reviewNutrition`, energy shifts, and iron needs. |
| **N-09** | ✅ Done | P2 | S | **Dietary Preferences & Allergens** | Profile settings (vegetarian, vegan, lactose-free, gluten-free, allergies) that boost matching foods in catalog search and inform the AI assistant's food selection. |
| **N-10** | ✅ Done | P2 | S | **Supplement Protocol Log** | Lightweight daily supplement list (pre-seeded with Creatine 5 g, Vitamin D, Omega-3) with dose/timing and adherence stats, integrated with habits or nutrition review. |

### Sports Trainer Backlog

| ID | Status | Priority | Effort | Feature | Description & Key Acceptance Criteria |
|---|---|---|---|---|---|
| **T-01** | ✅ Done | P0 | S | **In-Session Rest Timer & Quick Load Controls** | Interactive countdown timer inside `Session.tsx` auto-populated from each exercise's `restSec`, with audio/vibration alert, `+30s`/skip controls, and quick `±2.5 kg` steppers + plate calculator. |
| **T-02** | ✅ Done | P0 | S | **Per-Set RIR / RPE Logging** | Add optional `rir` (0–5) / `rpe` (6–10) field to `StrengthSet` in `Session.tsx` and `TrainingLog.tsx`; feed logged RIR into `weekly.ts` and AI coach context so effort is tracked alongside load. |
| **T-03** | ✅ Done | P0 | S | **Smart Double-Progression Targets** | Compute next-session load/rep suggestions directly in `Session.tsx` from the last session's reps, weight, and target rep range (e.g., *"All sets hit 12 reps → try +2.5 kg"*). |
| **T-04** | ✅ Done | P0 | M | **In-Session Exercise Swap & Equipment Filter** | Allow 1-tap swapping of any exercise in a `PlannedSession` with alternatives matching the same movement pattern and primary muscle group, plus gym equipment preferences in Profile. |
| **T-05** | ✅ Done | P1 | M | **Training Analytics Dashboard (e1RM & Muscle Volume)** | Add charts in Training/Plan showing per-lift e1RM progression over time, weekly hard sets per muscle group (vs. 10–20 set landmarks), and weekly aerobic minutes/distance. |
| **T-06** | ✅ Done | P1 | S | **Warm-Up Checklists & Ramp-Up Sets** | Auto-generate 2–3 ramp-up sets (`50% / 70% / 85%`) before the first heavy compound in `Session.tsx`, plus sport-specific dynamic warm-ups (e.g., FIFA 11+ for Football, shoulder prep for Swimming/Boxing). |
| **T-07** | ✅ Done | P1 | M | **Session-RPE (sRPE), Pace/HR Zones & Workload Ratio (ACWR)** | Capture post-session RPE (1–10) and optional HR zone / pace splits (`min/km` or `min/100m`); track Acute:Chronic Workload Ratio in `weekly.ts` to flag injury-risk spikes (`ACWR > 1.5`). |
| **T-08** | ✅ Done | P1 | M | **Body-Part-Aware Pain & Injury Modifications** | Distinguish acute joint/tendon pain from muscle soreness; flag exercises loading the painful `bodyPart` and suggest pain-free swaps instead of blindly deloading the entire body. |
| **T-09** | ✅ Done | P2 | M | **Baseline Assessments ("Trials")** | Replace the Trials placeholder with guided assessments (5RM/8RM estimates, 5 km / Cooper run, max pull-ups/push-ups, basic mobility screen) to seed starting weights and track performance milestones. |
| **T-10** | ✅ Done | P2 | S | **Exercise Form Cues, Machine Notes & Rank Injury/Vacation Pause** | Add 2–3 concise technique cues + persistent personal setup notes (seat/pin/grip) per exercise; add an "Injury / Illness / Rest Pause" mode in Profile that freezes XP inactivity drain (`xp.ts`) so athletes never train hurt to protect their rank. |
