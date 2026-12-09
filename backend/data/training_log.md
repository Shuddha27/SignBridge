# SignBridge Training Log (Real INCLUDE Data)

- **Timestamp (UTC):** 2026-12-09T20:40:11.998001+00:00
- **Winning Model:** `extra_trees_bal_vel1_stats0` (`include_velocity=True`)
- **Total Samples:** 590
- **Signer/Recording-Independent Overall Accuracy:** 96.67%
- **Signer/Recording-Independent Balanced Accuracy:** 89.70%
- **Trained Signs (10/25):** doctor, family, friend, hello, hospital, i, medicine, sick, thank_you, you
- **Not Trained Yet (15/25):** goodbye, please, sorry, yes, no, help, emergency, need, where, what, water, food, washroom, home, pain

## Sample Counts per Class
- `Idle`: 400 clips
- `doctor`: 14 clips
- `family`: 17 clips
- `friend`: 20 clips
- `hello`: 21 clips
- `hospital`: 20 clips
- `i`: 21 clips
- `medicine`: 14 clips
- `sick`: 21 clips
- `thank_you`: 21 clips
- `you`: 21 clips

## Per-Sign Accuracy (Test Split)
- `Idle`: 100.00%
- `doctor`: 66.67%
- `family`: 100.00%
- `friend`: 20.00%
- `hello`: 100.00%
- `hospital`: 100.00%
- `i`: 100.00%
- `medicine`: 100.00%
- `sick`: 100.00%
- `thank_you`: 100.00%
- `you`: 100.00%

## Per-Signer / Recording Group Accuracy (Test Split)
- `MVI_0015`: 100.00%
- `MVI_0029`: 100.00%
- `MVI_0032`: 100.00%
- `MVI_0037`: 100.00%
- `MVI_0039`: 100.00%
- `MVI_0058`: 100.00%
- `MVI_0063`: 100.00%
- `MVI_0068`: 100.00%
- `MVI_0069`: 100.00%
- `MVI_0089`: 100.00%
- `MVI_0112`: 100.00%
- `MVI_3397`: 100.00%
- `MVI_3398`: 100.00%
- `MVI_3480`: 100.00%
- `MVI_3562`: 100.00%
- `MVI_3641`: 100.00%
- `MVI_3976`: 66.67%
- `MVI_3977`: 66.67%
- `MVI_4081`: 100.00%
- `MVI_4232`: 100.00%
- `MVI_4246`: 100.00%
- `MVI_4999`: 75.00%
- `MVI_5170`: 100.00%
- `MVI_5171`: 100.00%
- `MVI_5322`: 100.00%
- `MVI_5324`: 100.00%
- `MVI_5329`: 100.00%
- `MVI_8635`: 100.00%
- `MVI_8648`: 66.67%
- `MVI_8667`: 100.00%
- `MVI_8668`: 100.00%
- `MVI_8876`: 66.67%
- `MVI_8934`: 100.00%
- `MVI_9364`: 100.00%
- `MVI_9442`: 100.00%
- `MVI_9443`: 100.00%
- `MVI_9886`: 100.00%
- `MVI_9914`: 100.00%
- `MVI_9916`: 100.00%
- `MVI_9920`: 100.00%
- `MVI_9926`: 100.00%
- `MVI_9950`: 100.00%
- `MVI_9951`: 100.00%
- `MVI_9957`: 100.00%
- `MVI_9959`: 100.00%
- `MVI_9983`: 100.00%
- `MVI_9984`: 100.00%

## Top Confusions (Test Split)
- `doctor` -> `Idle` (1x)
- `friend` -> `doctor` (1x)
- `friend` -> `i` (1x)
- `friend` -> `sick` (1x)
- `friend` -> `you` (1x)
