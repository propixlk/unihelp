# UniHelp v6.4 — ස්ථාපන මාර්ගෝපදේශය (සිංහල)

## 1. ගොනු යාවත්කාලීන කිරීම
1. ඔබේ UniHelp hosting folder එකේ (GitHub Pages / Netlify ආදී) තිබෙන පැරණි ගොනු මේ අලුත් ගොනු වලින් **replace** කරන්න:
   `index.html, app.js, v6.js, v6.css, pip.js, sw.js, manifest.webmanifest`
2. **අලුත් ගොනුව** `ai.js` එකත් එම folder එකටම දාන්න (index.html ළඟම).
3. `icons/` folder එක වෙනස් කරන්න එපා.
4. Upload කළාට පසු app එක open කර **2 වතාවක් refresh** කරන්න (අලුත් version එක load වෙන්න).
   - Phone එකේ install කරලා නම්: app එක සම්පූර්ණයෙන් close කරලා ආයෙ open කරන්න.
   - Settings පිටුවේ පහළ **"UniHelp v6.4"** කියලා පේනවා නම් update එක සාර්ථකයි.

> Google Apps Script (UniHelp_v4.gs) එක වෙනස් කරන්න අවශ්‍ය නැහැ.

## 2. නිවැරදි කළ දෝෂ (Pomodoro saving සහ අනෙකුත්)
- **Pomodoro session එක වැරදි දවසට save වීම** — Google Sheet එකෙන් එන දිනය UTC වලින් ආපු නිසා ශ්‍රී ලංකාවේ (UTC+5:30) session එක **ඊයේ** දවසට පෙන්නුවා. දැන් නිවැරදියි. (Attendance, tasks වලටත් මේ fix එක අදාළයි.)
- **Server එක "pomodoro" වර්ගය reject කළොත් session එක මැකී යාම** — දැන් එය සාමාන්‍ය row එකක් ලෙස Pomodoro sheet එකට නැවත යවනවා (Sync log එකේ සටහනක් පෙන්වයි).
- **App එක වසා තිබියදී timer එක ඉවර වුණාම break එක skip වීම** — නිවැරදියි.
- Sheet එකක් server එකෙන් නොආවොත් local data මැකී යාම — නිවැරදියි.
- "Long break every" = 1 දැම්මොත් හැම break එකම long වීම — දැන් අවම 2.
- Pause / reset කළත් ambient sound එක නොනැවතී play වීම — නිවැරදියි.

## 3. 🤖 AI Coach (100% නොමිලේ)
App එකේ **AI Coach** පිටුව (sidebar එකේ / phone එකේ **More → AI Coach**) සහ Home පිටුවේ **"Today's message"** card එක.

විශේෂාංග: 🌙 හෙට සැලැස්ම · ☀️ අද සැලැස්ම · 🧘 මනස සැහැල්ලු කිරීම (breathing circle) · 💭 හිතන්න උදව් · 📝 විභාග සූදානම · 📊 සතියේ සමාලෝචනය · 💪 Motivation · 💬 ඕනෑම දෙයක් අහන්න (chat).
එක් එක් message එක **Copy**, **🔊 Read (හඬින් කියවීම)**, **🗒 Notes වලට save** කරන්න පුළුවන්.

### මාදිලි දෙකක් තියෙනවා
| මාදිලිය | අවශ්‍යතා | විස්තරය |
|---|---|---|
| 📴 Smart offline | කිසිවක් නැහැ | ඔබේම data වලින් phone එක ඇතුළේම හදන messages. Internet නැතත් වැඩ. |
| 🤖 Gemini AI | නොමිලේ API key එකක් | සැබෑ AI messages, සිංහල/Singlish වලින්, chat. |

### Gemini API key එක ගන්නා ආකාරය (නොමිලේ, card එකක් ඕන නැහැ)
1. Browser එකේ **https://aistudio.google.com/app/apikey** වෙත යන්න.
2. ඔබේ Google account එකෙන් sign in වන්න (terms accept කරන්න).
3. **"Create API key"** ඔබන්න → project එකක් තෝරන්න / අලුතින් හදන්න.
4. `AIza...` වලින් පටන් ගන්නා key එක **Copy** කරන්න.
5. UniHelp → **AI Coach** → පහළ **⚙️ AI setup** →
   - **Gemini API key** එකට paste කරන්න
   - **Language**: English / **සිංහල** / Singlish තෝරන්න
   - **Your name**: ඔබේ නම
   - **Model**: හිස්ව තබන්න (app එක ස්වයංක්‍රීයව free model එකක් තෝරයි)
6. **Save** → **Test** ඔබන්න. "✅ Working" පෙන්නුවොත් සූදානම්!

### වැදගත් කරුණු
- Key එක **ඔබේ phone/PC එකේ පමණක්** save වෙනවා (Google Sheet එකට යන්නේ නැහැ). Key එක කාටවත් දෙන්න එපා.
- "Generate" ඔබන විට පමණක් ඔබේ timetable/tasks සාරාංශය Google වෙත යවනවා. Free tier එකේදී Google ඒ දත්ත ඔවුන්ගේ සේවා දියුණු කිරීමට භාවිතා කළ හැක — පුද්ගලික/රහස් දේ "Think" / "Ask" එකේ ලියන්න එපා.
- Free tier එකට දිනකට / මිනිත්තුවකට සීමාවක් ඇත. **"Free limit reached"** ආවොත් මිනිත්තුවක් හෝ හෙට වන තෙක් ඉන්න. ඒ අතරතුර app එක offline messages පෙන්වයි.
- Billing (card) එකතු කරන්න **එපා** — එසේ නොකළොත් කිසිම විටෙක ගාස්තුවක් අය නොවේ.
- Key එක වැඩ නොකරයි නම්: AI Studio එකෙන් අලුත් key එකක් හදලා නැවත paste කරන්න.

### ගැටලු විසඳීම
| ගැටලුව | විසඳුම |
|---|---|
| AI Coach පිටුව පේන්නේ නැහැ | `ai.js` upload කළාද, `index.html` අලුත් එකද බලන්න; refresh 2 වතාවක් |
| "API key is not valid" | Key එක සම්පූර්ණයෙන් copy කළාද බලන්න (හිස්තැන් නැතුව) |
| "Free limit reached" | ටික වෙලාවක් ඉන්න; offline message පෙන්වයි |
| සිංහල "Read" හඬ නැහැ | Phone එකේ සිංහල text-to-speech voice නැති විය හැක — English තෝරන්න |

මානසිකව අපහසු නම්: **1926** (ශ්‍රී ලංකා ජාතික මානසික සෞඛ්‍ය උපකාරක අංකය, නොමිලේ, පැය 24) අමතන්න.
