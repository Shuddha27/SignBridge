# SignBridge Training Log (Real INCLUDE Data)

- **Timestamp (UTC):** 2026-12-09T09:47:27.474436+00:00
- **Winning Model:** `random_forest` (`include_velocity=False`)
- **Total Samples:** 393
- **Signer/Recording-Independent Overall Accuracy:** 96.00%
- **Trained Signs (7/25):** doctor, hello, hospital, i, medicine, thank_you, you
- **Not Trained Yet (18/25):** goodbye, please, sorry, yes, no, help, emergency, need, where, what, water, food, washroom, home, pain, sick, friend, family

## Sample Counts per Class
- `Idle`: 264 clips
- `doctor`: 14 clips
- `hello`: 21 clips
- `hospital`: 17 clips
- `i`: 21 clips
- `medicine`: 14 clips
- `thank_you`: 21 clips
- `you`: 21 clips

## Per-Sign Accuracy (Test Split)
- `Idle`: 100.00%
- `doctor`: 50.00%
- `hello`: 100.00%
- `hospital`: 100.00%
- `i`: 83.33%
- `medicine`: 100.00%
- `thank_you`: 100.00%
- `you`: 66.67%

## Per-Signer / Recording Group Accuracy (Test Split)
- `MVI_0001`: 66.67%
- `MVI_0007`: 100.00%
- `MVI_0016`: 100.00%
- `MVI_0017`: 100.00%
- `MVI_0029`: 100.00%
- `MVI_0039`: 100.00%
- `MVI_0058`: 100.00%
- `MVI_0063`: 100.00%
- `MVI_0065`: 100.00%
- `MVI_0066`: 100.00%
- `MVI_0089`: 100.00%
- `MVI_0113`: 100.00%
- `MVI_3318`: 100.00%
- `MVI_3400`: 100.00%
- `MVI_3480`: 100.00%
- `MVI_3638`: 100.00%
- `MVI_4260`: 100.00%
- `MVI_4261`: 100.00%
- `MVI_4805`: 100.00%
- `MVI_5322`: 66.67%
- `MVI_8666`: 100.00%
- `MVI_8874`: 100.00%
- `MVI_8875`: 100.00%
- `MVI_8876`: 66.67%
- `MVI_9915`: 100.00%
- `MVI_9918`: 100.00%
- `MVI_9922`: 100.00%
- `MVI_9950`: 100.00%
- `MVI_9958`: 100.00%
- `MVI_9983`: 100.00%
- `MVI_9984`: 100.00%
- `MVI_9998`: 66.67%

## Top Confusions (Test Split)
- `doctor` -> `Idle` (2x)
- `i` -> `you` (1x)
- `you` -> `i` (1x)
