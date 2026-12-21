/* Civil locality index. Place names are a reading aid, independent of time,
   alert records and data import. There is no geometry below governorate level. */
export const civicIndex = (() => {
  const town = (he, ar, en, alt = '', parts = [], kind = 'יישוב') => ({
    he,
    ar,
    en,
    alt,
    parts,
    kind,
  })
  const city = (he, ar, en, alt, parts) => town(he, ar, en, alt, parts, 'עיר')
  const camp = (he, ar, en, alt = '') =>
    town('מחנה ' + he, 'مخيم ' + ar, en + ' Camp', alt, [], 'מחנה פליטים')
  const quarter = (he, ar, en, alt = '') => town(he, ar, en, alt, [], 'שכונה')
  const district = (ar, en, items) => ({ ar, en, items })
  return [
    district('شمال غزة', 'North Gaza', [
      city('ג׳באליה', 'جباليا', 'Jabalia', 'גבליה ג׳באליא Jabalya', [
        quarter('ג׳באליה אל־בלד', 'جباليا البلد', 'Jabalia al-Balad', 'Jabalia El Balad'),
      ]),
      city('בית לאהיא', 'بيت لاهيا', 'Beit Lahiya', 'בית לאהיה בית להיא בית להיה Beit Lahia', [
        quarter('אל־עטאטרה', 'العطاطرة', 'Al Atatra', 'Al Attatra'),
        quarter('א־סלאטין', 'السلاطين', 'As Salatin', 'Al Salateen'),
        quarter('אל־משרוע', 'المشروع', 'Al Mashrou', 'al mashroo'),
        quarter('אל־ח׳זאן', 'الخزان', 'Al Khazzan', 'Al Khazan'),
        quarter('אצלאן', 'أصلان', 'Aslan'),
      ]),
      city('בית חאנון', 'بيت حانون', 'Beit Hanoun', 'בית חנון Beit Hanun', [
        quarter('אל־בלד', 'البلد', 'Al Balad'),
        quarter('אל־אמל', 'الأمل', 'Al Amal'),
        quarter('א־סיכה', 'السكة', 'As Sikka', 'Al Sekka'),
        quarter('א־זייתון', 'الزيتون', 'Az Zeitoun', 'אל זיתון Al Zaytoun'),
        quarter('אל־בנאת', 'البنات', 'Al Banat'),
      ]),
      town('אום א־נאסר', 'أم النصر', 'Umm an Nasr', 'Um Al Naser Umm Al Nasser'),
      camp('ג׳באליה', 'جباليا', 'Jabalia', 'Jabalya'),
    ]),
    district('غزة', 'Gaza', [
      city('העיר עזה', 'غزة', 'Gaza City', 'עזה העיר', [
        quarter(
          'א־דרג׳',
          'الدرج',
          'Ad Daraj',
          'דרג׳ אל דרג׳ דרג אלדראג׳ דראג׳ al daraj ad darraj daraj',
        ),
        quarter(
          'א־תופאח',
          'التفاح',
          'At Tuffah',
          'אל תופאח תופח תפאח תופאח al tuffah tuffah tuffa tufah touffah',
        ),
        quarter('העיר העתיקה', 'البلدة القديمة', 'Old City', 'אל בלד'),
        quarter('א־רימאל', 'الرمال', 'Ar Rimal', 'רמאל אל רימאל remal'),
        quarter(
          'שג׳אעייה',
          'الشجاعية',
          'Ash Shuja’iyya',
          'שגאעיה שג׳עייה סג׳עייה Shujaiya Shujaiyya Shejaiya',
        ),
        quarter('א־זייתון', 'الزيتون', 'Az Zeitoun', 'אל זיתון זייתון Zaytoun Zaitoun Zaytun'),
        quarter('תל אל־הווא', 'تل الهوا', 'Tal al-Hawa', 'תל אלהוא תל אל הווא Tel el Hawa'),
        quarter('שייח׳ רדואן', 'الشيخ رضوان', 'Sheikh Radwan', 'שיח רדואן שייח רצ׳ואן'),
        quarter('שייח׳ עג׳לין', 'الشيخ عجلين', 'Sheikh Ijlin', 'שיח עגלין Sheikh Ajleen'),
        quarter('א־נסר', 'النصر', 'An Nasr', 'א נאסר Al Nasser'),
        quarter('א־סברה', 'الصبرة', 'As Sabra', 'אל צברה א צברה Sabra'),
      ]),
      town('א־זהרא', 'مدينة الزهراء', 'Az Zahra', 'אל זהרא מדינת א זהרא Madinat al Zahra'),
      town('אל־מוע׳ראקה', 'المغراقة', 'Al Mughraqa', 'אל מוגראקה אל מע׳ראקה Al Mughraga'),
      town('ג׳וחור א־דיכ', 'جحر الديك', 'Juhor ad-Dik', 'גוחר א דיק גוחור א דיק Juhr al Dik'),
      camp('א־שאטי', 'الشاطئ', 'Ash Shati', 'שאטי שאטי אל שאטי Beach Camp'),
    ]),
    district('دير البلح', 'Deir al-Balah', [
      city('דיר אל־בלח', 'دير البلح', 'Deir al-Balah', 'דיר אל בלח Dair el Balah Deir al Balakh', [
        quarter('אל־בלד', 'البلد', 'Al Balad'),
        quarter('אל־בצה', 'البصة', 'Al Bassa', 'אל בסה'),
        quarter('א־סלאם', 'السلام', 'As Salam', 'אל סלאם'),
        quarter('אל־ברכה', 'البركة', 'Al Baraka', 'Al Barka'),
        quarter('אל־חכר', 'الحكر', 'Al Hikr', 'Heker'),
        quarter('אל־כראמה', 'الكرامة', 'Al Karama', 'אל כראמה'),
        quarter('אבו עריף', 'أبو عريف', 'Abu Arif', 'Abu Areef'),
        quarter('בשארה', 'بشارة', 'Bishara'),
        quarter('צלאח א־דין', 'صلاح الدين', 'Salah ad-Din', 'סלאח א דין'),
        quarter('אל־חדבה', 'الحدبة', 'Al Hadaba'),
      ]),
      town(
        'אל־בורייג׳',
        'البريج',
        'Al Bureij',
        'בוריג בריג בורייג אל בוריג אל בריג al borig al burij al bureig al breij al burej al buraij',
      ),
      town('א־נוסייראת', 'النصيرات', 'An Nuseirat', 'אל נוסיראת נוסייראת Nuseyrat Nusayrat'),
      town('אל־מגאזי', 'المغازي', 'Al Maghazi', 'אל מע׳אזי אל מגזי Magazi'),
      town('א־זוואידה', 'الزوايدة', 'Az Zawayda', 'אל זואידה זוואידה Zawaida'),
      town('אל־מוסדר', 'المصدر', 'Al Musaddar', 'אל מצדר אל מסדר Musaddar Al Musadar'),
      town('ואדי א־סלקא', 'وادي السلقا', 'Wadi as Salqa', 'ואדי סלקה Wadi Salqa'),
      camp('דיר אל־בלח', 'دير البلح', 'Deir al-Balah'),
      camp(
        'אל־בורייג׳',
        'البريج',
        'Al Bureij',
        'בוריג בריג בורייג אל בוריג אל בריג al borig al burij al bureig al breij al burej al buraij',
      ),
      camp('א־נוסייראת', 'النصيرات', 'An Nuseirat', 'אל נוסיראת נוסייראת Nuseyrat Nusayrat'),
      camp('אל־מגאזי', 'المغازي', 'Al Maghazi', 'אל מע׳אזי אל מגזי Magazi'),
    ]),
    district('خان يونس', 'Khan Yunis', [
      city('ח׳אן יונס', 'خان يونس', 'Khan Yunis', 'חאן יוניס Khan Younis Khan Younes', [
        quarter('מרכז העיר', 'مركز المدينة', 'City Centre', 'City Center'),
        quarter('אל־אמל', 'الأمل', 'Al Amal'),
        quarter('אל־מנארה', 'المنارة', 'Al Manara', 'Manarah'),
        quarter('אל־מחטה', 'المحطة', 'Al Mahatta', 'Al Mahattah'),
        quarter('אל־כתיבה', 'الكتيبة', 'Al Katiba', 'אל קטיבה Al Kateebeh'),
        quarter('א־סטר', 'السطر', 'As Sater', 'אל סתר'),
        quarter('שייח׳ נאסר', 'الشيخ ناصر', 'Sheikh Nasser', 'Sheikh Naser'),
        quarter('אל־בטן א־סמין', 'البطن السمين', 'Al Batn as-Samin', 'בטן א סמין Batn Sameen'),
        quarter('מען', 'معن', 'Ma’an', 'Main'),
        quarter('ג׳ורת א־לוט', 'جورة اللوت', 'Jurat al-Lut', 'Jourat al Loot'),
        quarter('אל־ג׳לאא', 'الجلاء', 'Al Jalaa'),
        quarter('א־נסר', 'النصر', 'An Nasr', 'Al Nasser'),
        quarter('א־תחריר', 'التحرير', 'At Tahrir', 'אל תחריר'),
        quarter('קיזאן א־נג׳אר', 'قيزان النجار', 'Qizan an-Najjar', 'קיזאן אל נג׳אר'),
        quarter('קיזאן אבו רשואן', 'قيزان أبو رشوان', 'Qizan Abu Rashwan'),
        quarter('קאע אל־קוריין', 'قاع القرين', 'Qa al-Qurayn', 'Qa al Qurein'),
        quarter('אל־מוואסי הדרומית', 'المواصي الجنوبي', 'Southern Al Mawasi', 'אל מואסי'),
      ]),
      town('בני סוהילה', 'بني سهيلا', 'Bani Suheila', 'בני סהילא Bani Suhaila'),
      town('אל־קרארה', 'القرارة', 'Al Qarara', 'קרארה אל קרארא'),
      town('עבסאן אל־כבירה', 'عبسان الكبيرة', 'Abasan al-Kabira', 'עבסאן הגדולה Abasan al Kabirah'),
      town('עבסאן אל־ג׳דידה', 'عبسان الجديدة', 'Abasan al-Jadida', 'עבסאן החדשה Abasan al Jadideh'),
      town('ח׳וזאעה', 'خزاعة', 'Khuza’a', 'חוזאעה חוזעה Khuzah'),
      town('אל־פוח׳ארי', 'الفخاري', 'Al Fukhkhari', 'אל פחארי Al Fukhari'),
      camp('ח׳אן יונס', 'خان يونس', 'Khan Yunis', 'חאן יוניס Khan Younis'),
    ]),
    district('رفح', 'Rafah', [
      city('רפיח', 'رفح', 'Rafah', 'Rafah City Rafiah', [
        quarter(
          'תל א־סולטאן',
          'تل السلطان',
          'Tal as-Sultan',
          'תל אל סולטאן תל סולטאן Tel al Sultan',
        ),
        quarter('אל־ג׳נינה', 'الجنينة', 'Al Geneina', 'Al Junayna Al Jenina'),
        quarter('א־שאבורה', 'الشابورة', 'Ash Shabura', 'Shaboura'),
        quarter('א־סלאם', 'السلام', 'As Salam', 'אל סלאם'),
        quarter('אל־מוואסי', 'المواصي', 'Al Mawasi', 'אל מואסי'),
        quarter('מערב רפיח', 'رفح الغربية', 'West Rafah', 'רפיח המערבית'),
        quarter('אל־ברזיל', 'البرازيل', 'Al Brazil', 'ברזיל Brazil'),
        quarter('ח׳רבת אל־עדס', 'خربة العدس', 'Khirbet al-Adas', 'חרבת עדס'),
        quarter('א־זוהור', 'الزهور', 'Az Zuhur', 'Al Zohour'),
        quarter('אל־ביוכ', 'البيوك', 'Al Bayuk', 'אל ביוק'),
        quarter('מוסבח', 'مصبح', 'Musabbah', 'מסבח Mosbeh'),
        quarter('אל־חשאש', 'الحشاش', 'Al Hashash'),
      ]),
      town('א־נסר', 'النصر', 'An Nasr', 'א נאסר Al Naser Al Nasser'),
      town('א־שוכה', 'الشوكة', 'Ash Shoka', 'אל שוכה Shokat as Sufi Shouka'),
      camp('רפיח', 'رفح', 'Rafah', 'Rafiah'),
    ]),
  ]
})()

export const sourcePairs = [
  [
    'מרשם היישובים של הלשכה הפלסטינית לסטטיסטיקה',
    'https://www.pcbs.gov.ps/Portals/_PCBS/Class/English/Geography/localities-2017-class.pdf#page=86',
  ],
  [
    'מדריך היישובים והשכונות של האו״ם',
    'https://www.ochaopt.org/sites/default/files/ocha_opt_gaza_crisis_neighbourhoods_map_2009_01_26.pdf',
  ],
  ['עיריית עזה', 'https://gaza-city.org/city/quarters'],
  ['עיריית דיר אל־בלח', 'https://www.modb.ps/main/about/14'],
  [
    'עיריית ח׳אן יונס',
    'https://khany-mun.org/pages/%D9%84%D8%AC%D8%A7%D9%86%20%D8%A7%D9%84%D8%A3%D8%AD%D9%8A%D8%A7%D8%A1',
  ],
  ['עיריית רפיח', 'https://murafah.org/mun/public/topic/22'],
]
