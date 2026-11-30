import { db, runInTransaction } from './db.ts';

function isoDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400 * 1000);
  return d.toISOString();
}

export function seedPilotDatabaseIfEmpty(): void {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM root_cause_clusters').get() as { cnt: number };
  if (existing.cnt > 0) return;

  runInTransaction(() => {
    const insertCluster = db.prepare(`
      INSERT INTO root_cause_clusters (
        id, title, department, category, primary_district, affected_blocks,
        root_cause_summary_en, root_cause_summary_hi, evidence_signals,
        recommended_sop, severity, status, review_status, grievance_count,
        repeat_rate_pct, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const clusters = [
      [
        'RC-PHE-001',
        'Riser Pipe Corrosion & Cylinder Washer Wear in India Mark II Handpumps',
        'PHE (Rural Water Supply)',
        'Handpump Repair',
        'Sehore',
        JSON.stringify(['Nasrullaganj', 'Ichhawar', 'Ashta']),
        'Field crews tighten surface handle bolts without extracting corroded riser pipes or replacing worn leather/nitrile cylinder buckets, causing handpumps to lose prime within 10–14 days.',
        'हैंडपंप मरम्मत में केवल ऊपरी हैंडल बोल्ट कसे जा रहे हैं, जबकि जंग लगी राइजर पाइप और घिसे सिलेंडर वॉशर न बदलने से 10–14 दिनों में पानी फिर बंद हो जाता है।',
        JSON.stringify([
          '14 grievances mention "हैंडपंप फिर से खराब" within 21 days of ticket closure',
          'Reopen rate of 54% concentrated in Nasrullaganj & Ichhawar rocky strata wards',
          'Repeated keywords: "पानी नहीं उठा रहा", "washer / cylinder", "2 बार बंद"',
        ]),
        'Mandate full cylinder-and-riser extraction checklist with photo-verified washer replacement for any handpump reopened >= 2 times in 60 days.',
        'critical',
        'active',
        'accepted',
        9,
        55.6,
        isoDaysAgo(78),
        isoDaysAgo(2),
      ],
      [
        'RC-PHE-002',
        'Tail-End Pressure Drop & Unscheduled Gate-Valve Tampering in Nal Jal Schemes',
        'PHE (Rural Water Supply)',
        'Nal Jal Pipeline',
        'Vidisha',
        JSON.stringify(['Basoda', 'Sironj', 'Gyaraspur']),
        'Elevated habitations at the tail end of multi-village Nal Jal distribution lines receive zero pressure because mid-line gate valves lack lockable chambers and bypass connections bleed pressure.',
        'नल जल योजना की अंतिम छोर की बस्तियों में दबाव शून्य रहता है क्योंकि बीच के गेट-वाल्व लॉक नहीं हैं और अनधिकृत बायपास से पानी पहले ही रुक जाता है।',
        JSON.stringify([
          '11 complaints from Basoda & Sironj tail-end wards citing 0 supply during morning slot',
          'Near-duplicate reports across 3 adjacent gram panchayats along Feeder Line B',
          'Keywords: "टंकी में पानी नहीं चढ़ता", "tail end low pressure", "वाल्व खुला छोड़ देते हैं"',
        ]),
        'Install tamper-resistant valve boxes with timed rotational zone scheduling and deploy pressure gauges at tail-end standposts.',
        'critical',
        'active',
        'accepted',
        8,
        50.0,
        isoDaysAgo(65),
        isoDaysAgo(3),
      ],
      [
        'RC-PHE-003',
        'Three-Phase Transformer Voltage Drop Causing Borewell Motor Burnouts',
        'PHE (Rural Water Supply)',
        'Motor & Power Supply',
        'Raisen',
        JSON.stringify(['Goharganj', 'Bareli', 'Begamganj']),
        'PHE tickets are closed as "feeder fault outside PHE scope" while rural distribution transformers suffer single-phasing and low-voltage spikes, leaving overhead tanks dry for weeks.',
        'ग्रामीण ट्रांसफार्मर में कम वोल्टेज और फेज फॉल्ट के कारण बोरवेल मोटर बार-बार जल रही है, लेकिन विभागीय समन्वय न होने से शिकायतें बिना पानी आपूर्ति के बंद हो जाती हैं।',
        JSON.stringify([
          'Cross-department dependency flag triggered on 78% of Goharganj & Bareli tickets',
          '43% reopen rate after "electricity issue" closure remarks without joint resolution',
          'Keywords: "मोटर जल गई", "low voltage", "बिजली विभाग को ट्रांसफर"',
        ]),
        'Trigger automatic joint PHE–Power Discom weekly escalation tag and install auto-cut phase-failure starters on 5HP+ rural pumping stations.',
        'elevated',
        'active',
        'refined',
        7,
        42.9,
        isoDaysAgo(54),
        isoDaysAgo(1),
      ],
      [
        'RC-PHE-004',
        'Post-Monsoon Turbidity & Inconsistent Bleaching-Powder Chlorination',
        'PHE (Rural Water Supply)',
        'Water Quality & Chlorination',
        'Bhopal Rural',
        JSON.stringify(['Berasia', 'Phanda', 'Budhni']),
        'Shallow open-well sources linked to rural overhead tanks show elevated turbidity and odor spikes after heavy rainfall due to missed weekly orthotolidine (OT) residual chlorine checks.',
        'बारिश के बाद उथले स्रोतों से जुड़े ओवरहेड टैंकों में गंदले और बदबूदार पानी की शिकायतें बढ़ी हैं क्योंकि साप्ताहिक क्लोरीन जांच नियमित नहीं हो रही।',
        JSON.stringify([
          '+68% surge in water-odor complaints over last 14 days in Berasia & Budhni',
          'Zero residual chlorine test log attached to 5 of 6 recent closures',
          'Keywords: "गंदा पानी", "बदबू", "dirty muddy water in tap"',
        ]),
        'Conduct immediate 48-hour OT field testing drive across Berasia & Budhni OHTs and log batch chlorination dosage in Gram Panchayat registers.',
        'elevated',
        'monitoring',
        'pending',
        6,
        33.3,
        isoDaysAgo(32),
        isoDaysAgo(1),
      ],
      [
        'RC-PHE-005',
        'Unverified Field Closures Driving Multi-Cycle Citizen Reopens',
        'PHE (Rural Water Supply)',
        'Closure Verification',
        'Sehore',
        JSON.stringify(['Ashta', 'Budhni', 'Basoda', 'Bareli']),
        'Generic closure remarks ("समस्या का निराकरण किया गया") are entered without recording water-flow restore confirmation from the habitation, triggering 2–3 citizen reopens per complaint.',
        'बिना भौतिक सत्यापन के सामान्य क्लोज़र टिप्पणी दर्ज करने से नागरिक 2 से 3 बार शिकायत पुनः खोल रहे हैं।',
        JSON.stringify([
          'Average reopen count 2.4x higher when closure note < 25 characters',
          'Citizen text explicitly states "बिना आए शिकायत बंद कर दी"',
          'Observed across 4 blocks spanning Sehore, Vidisha, and Raisen',
        ]),
        'Require structured restoration evidence (site timestamp + habitation standpost check) and callback verification before marking repeat tickets closed.',
        'moderate',
        'active',
        'pending',
        6,
        66.7,
        isoDaysAgo(48),
        isoDaysAgo(4),
      ],
    ];

    for (const c of clusters) {
      insertCluster.run(...c);
    }

    const insertGrievance = db.prepare(`
      INSERT INTO grievances (
        id, external_ref, department, category, subcategory, district, block,
        language, redacted_text, pii_redacted_count, audio_consent_verified,
        status, reopen_count, is_repeat_location, duplicate_group_id,
        resolution_quality_flag, cluster_id, filed_at, closed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const grievances = [
      ['CM181-8401', '181-MP-2026-8401', 'PHE', 'Handpump Repair', 'Cylinder/Washer Failure', 'Sehore', 'Nasrullaganj', 'hi', 'ग्राम पंचायत लाड़कुई वार्ड 4 का इंडिया मार्क II हैंडपंप 12 दिन में तीसरी बार खराब हो गया है। पिछली बार केवल बोल्ट कसा गया, वॉशर नहीं बदला गया। संपर्क: [REDACTED_PHONE]', 1, 1, 'reopened', 3, 1, 'DUP-SEH-NAS', 'chronic_asset_failure', 'RC-PHE-001', isoDaysAgo(4), null],
      ['CM181-8402', '181-MP-2026-8402', 'PHE', 'Handpump Repair', 'Riser Pipe Leak', 'Sehore', 'Nasrullaganj', 'hi', 'लाड़कुई मेन रोड वाला हैंडपंप पानी नहीं उठा रहा है, हैंडल खाली चल रहा है। [REDACTED_NAME] द्वारा पहले भी शिकायत की गई थी।', 1, 0, 'reopened', 2, 1, 'DUP-SEH-NAS', 'chronic_asset_failure', 'RC-PHE-001', isoDaysAgo(9), null],
      ['CM181-8403', '181-MP-2026-8403', 'PHE', 'Handpump Repair', 'Cylinder/Washer Failure', 'Sehore', 'Ichhawar', 'mixed', 'Ichhawar block gram Kheri mein handpump 10 din pehle repair hua tha, ab phir se पानी नहीं दे रहा। Pipe mein rust hai.', 0, 0, 'open', 2, 1, 'DUP-SEH-ICH', 'chronic_asset_failure', 'RC-PHE-001', isoDaysAgo(12), null],
      ['CM181-8404', '181-MP-2026-8404', 'PHE', 'Handpump Repair', 'Riser Pipe Leak', 'Sehore', 'Ashta', 'en', 'Handpump near primary school in Ashta Gram Panchayat stopped lifting water again 8 days after previous ticket closure.', 0, 0, 'reopened', 2, 1, null, 'chronic_asset_failure', 'RC-PHE-001', isoDaysAgo(18), null],
      ['CM181-8405', '181-MP-2026-8405', 'PHE', 'Handpump Repair', 'Cylinder/Washer Failure', 'Sehore', 'Nasrullaganj', 'hi', 'वार्ड 6 में हैंडपंप से केवल 2 बाल्टी के बाद हवा आती है, सिलेंडर बदलवाने की मांग की गई है।', 0, 0, 'closed', 1, 1, 'DUP-SEH-NAS', 'normal', 'RC-PHE-001', isoDaysAgo(27), isoDaysAgo(22)],
      ['CM181-8406', '181-MP-2026-8406', 'PHE', 'Handpump Repair', 'Riser Pipe Leak', 'Sehore', 'Ichhawar', 'hi', 'इछावर के ग्राम बिछोली में हैंडपंप पाइप सड़ने से गंदा पानी व कम प्रेशर आ रहा है। मोबाइल [REDACTED_PHONE]', 1, 0, 'in_progress', 1, 1, 'DUP-SEH-ICH', 'chronic_asset_failure', 'RC-PHE-001', isoDaysAgo(33), null],
      ['CM181-8407', '181-MP-2026-8407', 'PHE', 'Handpump Repair', 'Cylinder/Washer Failure', 'Sehore', 'Nasrullaganj', 'en', 'Repeat breakdown at Ward 4 Nasrullaganj handpump. Cylinder washer worn out.', 0, 0, 'closed', 0, 1, null, 'normal', 'RC-PHE-001', isoDaysAgo(46), isoDaysAgo(41)],
      ['CM181-8408', '181-MP-2026-8408', 'PHE', 'Handpump Repair', 'Handle Assembly', 'Sehore', 'Ashta', 'hi', 'आष्टा ग्राम में हैंडपंप की चेन और रॉड टूट गई है।', 0, 0, 'closed', 0, 0, null, 'normal', 'RC-PHE-001', isoDaysAgo(62), isoDaysAgo(58)],
      ['CM181-8409', '181-MP-2026-8409', 'PHE', 'Handpump Repair', 'Cylinder/Washer Failure', 'Sehore', 'Ichhawar', 'hi', 'पिछले महीने दो बार सुधार के बाद भी हैंडपंप बंद है।', 0, 0, 'closed', 0, 1, null, 'normal', 'RC-PHE-001', isoDaysAgo(74), isoDaysAgo(69)],

      ['CM181-8410', '181-MP-2026-8410', 'PHE', 'Nal Jal Pipeline', 'Tail-End Zero Pressure', 'Vidisha', 'Basoda', 'hi', 'बासौदा की अंतिम छोर की बस्ती में नल जल योजना की लाइन से 18 दिनों से पानी नहीं पहुंचा है। बीच के वाल्व खुले रहते हैं।', 0, 1, 'reopened', 2, 1, 'DUP-VID-BAS', 'chronic_asset_failure', 'RC-PHE-002', isoDaysAgo(3), null],
      ['CM181-8411', '181-MP-2026-8411', 'PHE', 'Nal Jal Pipeline', 'Gate Valve Tampering', 'Vidisha', 'Basoda', 'mixed', 'Basoda Ward 9 tail-end houses getting zero water pressure during morning 6-8 AM supply slot. Valve chamber lock broken.', 0, 0, 'open', 1, 1, 'DUP-VID-BAS', 'chronic_asset_failure', 'RC-PHE-002', isoDaysAgo(7), null],
      ['CM181-8412', '181-MP-2026-8412', 'PHE', 'Nal Jal Pipeline', 'Tail-End Zero Pressure', 'Vidisha', 'Sironj', 'hi', 'सिरोंज फीडर लाइन के ऊपरी मोहल्ले में टंकी में पानी नहीं चढ़ रहा है। प्रार्थी [REDACTED_NAME] मोबाइल [REDACTED_PHONE]', 2, 0, 'reopened', 3, 1, 'DUP-VID-SIR', 'premature_closure_risk', 'RC-PHE-002', isoDaysAgo(11), null],
      ['CM181-8413', '181-MP-2026-8413', 'PHE', 'Nal Jal Pipeline', 'Bypass Leakage', 'Vidisha', 'Sironj', 'hi', 'सिरोंज मुख्य पाइपलाइन पर अवैध जोड़ के कारण अंतिम गांव तक पानी बंद है।', 0, 0, 'in_progress', 1, 1, 'DUP-VID-SIR', 'chronic_asset_failure', 'RC-PHE-002', isoDaysAgo(21), null],
      ['CM181-8414', '181-MP-2026-8414', 'PHE', 'Nal Jal Pipeline', 'Tail-End Zero Pressure', 'Vidisha', 'Gyaraspur', 'en', 'Low pressure in elevated habitation of Gyaraspur Nal Jal feeder line for past 2 weeks.', 0, 0, 'closed', 0, 1, null, 'normal', 'RC-PHE-002', isoDaysAgo(35), isoDaysAgo(29)],
      ['CM181-8415', '181-MP-2026-8415', 'PHE', 'Nal Jal Pipeline', 'Gate Valve Tampering', 'Vidisha', 'Basoda', 'hi', 'बासौदा बस्ती में पानी का दबाव बहुत कम है, वाल्व समय सारणी से नहीं खुलता।', 0, 0, 'closed', 0, 1, null, 'normal', 'RC-PHE-002', isoDaysAgo(49), isoDaysAgo(43)],
      ['CM181-8416', '181-MP-2026-8416', 'PHE', 'Nal Jal Pipeline', 'Pipe Burst', 'Vidisha', 'Sironj', 'en', 'Main PVC distribution joint leaking near culvert in Sironj.', 0, 0, 'closed', 0, 0, null, 'normal', 'RC-PHE-002', isoDaysAgo(60), isoDaysAgo(55)],
      ['CM181-8417', '181-MP-2026-8417', 'PHE', 'Nal Jal Pipeline', 'Tail-End Zero Pressure', 'Vidisha', 'Gyaraspur', 'hi', 'ग्यारसपुर के अंतिम वार्ड में 10 दिन से नल सूखे हैं।', 0, 0, 'closed', 0, 0, null, 'normal', 'RC-PHE-002', isoDaysAgo(70), isoDaysAgo(63)],

      ['CM181-8418', '181-MP-2026-8418', 'PHE', 'Motor & Power Supply', 'Transformer Voltage Drop', 'Raisen', 'Goharganj', 'hi', 'गोहरगंज नल जल पंप हाउस की मोटर कम वोल्टेज से फिर जल गई है। पिछली शिकायत बिजली विभाग का हवाला देकर बंद कर दी गई।', 0, 0, 'reopened', 2, 1, 'DUP-RAI-GOH', 'cross_dept_dependency', 'RC-PHE-003', isoDaysAgo(5), null],
      ['CM181-8419', '181-MP-2026-8419', 'PHE', 'Motor & Power Supply', 'Single Phasing Fault', 'Raisen', 'Goharganj', 'en', 'Overhead tank pumping stopped for 9 days in Goharganj due to single-phasing voltage fluctuation burning 5HP submersible.', 0, 0, 'open', 1, 1, 'DUP-RAI-GOH', 'cross_dept_dependency', 'RC-PHE-003', isoDaysAgo(10), null],
      ['CM181-8420', '181-MP-2026-8420', 'PHE', 'Motor & Power Supply', 'Motor Burnout', 'Raisen', 'Bareli', 'mixed', 'Bareli ward 2 pump motor burnt twice this month because starter auto-cut is bypassed. Voltage unstable.', 0, 0, 'reopened', 2, 1, null, 'cross_dept_dependency', 'RC-PHE-003', isoDaysAgo(16), null],
      ['CM181-8421', '181-MP-2026-8421', 'PHE', 'Motor & Power Supply', 'Transformer Voltage Drop', 'Raisen', 'Begamganj', 'hi', 'बेगमगंज में टंकी भरने वाली मोटर वोल्टेज कम होने से नहीं चल पा रही।', 0, 0, 'in_progress', 0, 0, null, 'cross_dept_dependency', 'RC-PHE-003', isoDaysAgo(26), null],
      ['CM181-8422', '181-MP-2026-8422', 'PHE', 'Motor & Power Supply', 'Starter Failure', 'Raisen', 'Goharganj', 'hi', 'पंप स्टार्टर जलने से 6 दिन से सप्लाई बंद है।', 0, 0, 'closed', 0, 1, null, 'normal', 'RC-PHE-003', isoDaysAgo(42), isoDaysAgo(36)],
      ['CM181-8423', '181-MP-2026-8423', 'PHE', 'Motor & Power Supply', 'Motor Burnout', 'Raisen', 'Bareli', 'en', 'Motor rewinding delayed by 12 days at Bareli OHT.', 0, 0, 'closed', 0, 0, null, 'cross_dept_dependency', 'RC-PHE-003', isoDaysAgo(56), isoDaysAgo(48)],
      ['CM181-8424', '181-MP-2026-8424', 'PHE', 'Motor & Power Supply', 'Power Feeder Outage', 'Raisen', 'Begamganj', 'hi', 'बिजली सप्लाई कम मिलने से टंकी आधी ही भरती है।', 0, 0, 'closed', 0, 0, null, 'normal', 'RC-PHE-003', isoDaysAgo(71), isoDaysAgo(66)],

      ['CM181-8425', '181-MP-2026-8425', 'PHE', 'Water Quality & Chlorination', 'Post-Rain Turbidity', 'Bhopal Rural', 'Berasia', 'hi', 'बैरसिया के ग्राम हर्राखेड़ा में बारिश के बाद नलों से मटमैला और बदबूदार पानी आ रहा है। टंकी में ब्लीचिंग पाउडर नहीं डाला गया।', 0, 1, 'open', 1, 1, 'DUP-BHO-BER', 'normal', 'RC-PHE-004', isoDaysAgo(2), null],
      ['CM181-8426', '181-MP-2026-8426', 'PHE', 'Water Quality & Chlorination', 'Chlorination Lapse', 'Bhopal Rural', 'Berasia', 'en', 'Tap water in Berasia sector 3 has foul smell and suspended mud for past 5 days. No OT chlorine test done.', 0, 0, 'open', 1, 1, 'DUP-BHO-BER', 'normal', 'RC-PHE-004', isoDaysAgo(4), null],
      ['CM181-8427', '181-MP-2026-8427', 'PHE', 'Water Quality & Chlorination', 'Post-Rain Turbidity', 'Bhopal Rural', 'Phanda', 'hi', 'फंदा ब्लॉक में ओवरहेड टैंक की सफाई न होने से गंदा पानी आ रहा है। संपर्क [REDACTED_EMAIL]', 1, 0, 'in_progress', 0, 0, null, 'normal', 'RC-PHE-004', isoDaysAgo(8), null],
      ['CM181-8428', '181-MP-2026-8428', 'PHE', 'Water Quality & Chlorination', 'Chlorination Lapse', 'Sehore', 'Budhni', 'mixed', 'Budhni Narmada intake line supplying turbid water after heavy rain; bleaching dose missing.', 0, 0, 'open', 0, 0, null, 'normal', 'RC-PHE-004', isoDaysAgo(11), null],
      ['CM181-8429', '181-MP-2026-8429', 'PHE', 'Water Quality & Chlorination', 'Post-Rain Turbidity', 'Bhopal Rural', 'Berasia', 'hi', 'बैरसिया में पीने के पानी का रंग पीला है, बच्चों में पेट दर्द की शिकायत बढ़ रही है।', 0, 0, 'closed', 0, 1, 'DUP-BHO-BER', 'normal', 'RC-PHE-004', isoDaysAgo(24), isoDaysAgo(20)],
      ['CM181-8430', '181-MP-2026-8430', 'PHE', 'Water Quality & Chlorination', 'OHT Cleaning Due', 'Bhopal Rural', 'Phanda', 'en', 'Overhead tank cleaning overdue in Phanda Gram Panchayat.', 0, 0, 'closed', 0, 0, null, 'normal', 'RC-PHE-004', isoDaysAgo(39), isoDaysAgo(35)],

      ['CM181-8431', '181-MP-2026-8431', 'PHE', 'Closure Verification', 'Unverified Closure', 'Sehore', 'Ashta', 'hi', 'मेरा नाम [REDACTED_NAME] है, बिना गांव आए और बिना पानी चालू किए ही मेरी पिछली शिकायत बंद कर दी गई।', 1, 1, 'reopened', 3, 1, null, 'premature_closure_risk', 'RC-PHE-005', isoDaysAgo(3), null],
      ['CM181-8432', '181-MP-2026-8432', 'PHE', 'Closure Verification', 'Unverified Closure', 'Sehore', 'Budhni', 'hi', 'शिकायत पोर्टल पर निराकरण लिख दिया गया है पर नल में एक बूंद पानी नहीं आया। [REDACTED_PHONE]', 1, 0, 'reopened', 2, 1, null, 'premature_closure_risk', 'RC-PHE-005', isoDaysAgo(13), null],
      ['CM181-8433', '181-MP-2026-8433', 'PHE', 'Closure Verification', 'Generic Remark Closure', 'Vidisha', 'Basoda', 'en', 'Ticket closed with generic remark without calling resident or checking standpost flow.', 0, 0, 'reopened', 2, 1, null, 'premature_closure_risk', 'RC-PHE-005', isoDaysAgo(19), null],
      ['CM181-8434', '181-MP-2026-8434', 'PHE', 'Closure Verification', 'Unverified Closure', 'Raisen', 'Bareli', 'hi', 'बिना आए शिकायत बंद कर दी, कृपया मौके पर जांच कराएं।', 0, 0, 'reopened', 1, 1, null, 'premature_closure_risk', 'RC-PHE-005', isoDaysAgo(29), null],
      ['CM181-8435', '181-MP-2026-8435', 'PHE', 'Closure Verification', 'Generic Remark Closure', 'Sehore', 'Ashta', 'en', 'Second reopen after automated closure notice; water supply still interrupted.', 0, 0, 'closed', 2, 1, null, 'premature_closure_risk', 'RC-PHE-005', isoDaysAgo(44), isoDaysAgo(38)],
      ['CM181-8436', '181-MP-2026-8436', 'PHE', 'Closure Verification', 'Unverified Closure', 'Bhopal Rural', 'Phanda', 'hi', 'पोर्टल पर समाधान दिखाया गया लेकिन टंकी लीकेज जारी है।', 0, 0, 'closed', 0, 0, null, 'premature_closure_risk', 'RC-PHE-005', isoDaysAgo(59), isoDaysAgo(52)],
    ];

    for (const g of grievances) {
      insertGrievance.run(...g);
    }

    const insertIntervention = db.prepare(`
      INSERT INTO interventions (
        id, cluster_id, title, action_plan, department, district, block,
        owner_name, status, due_date, baseline_repeat_rate, current_repeat_rate,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const interventions = [
      ['INT-101', 'RC-PHE-001', 'Cylinder & Riser Extraction Drive (Nasrullaganj & Ichhawar)', 'Deploy mobile handpump crane units to 14 repeat-failure locations; mandate nitrile washer + GI riser joint replacement with photo log.', 'PHE', 'Sehore', 'Nasrullaganj', 'Sub-Divisional Engineer (PHE Sehore)', 'in_progress', isoDaysAgo(-10).slice(0, 10), 58.0, 34.0, null, isoDaysAgo(25), isoDaysAgo(2)],
      ['INT-102', 'RC-PHE-002', 'Lockable Gate-Valve Chambers & Rotational Zone Schedule', 'Fabricate and lock 18 mid-line valve chambers on Basoda Feeder B; publish morning/evening rotational release timetable at GP notice boards.', 'PHE', 'Vidisha', 'Basoda', 'Block Coordinator & AE (Basoda)', 'in_progress', isoDaysAgo(-14).slice(0, 10), 52.0, 39.0, null, isoDaysAgo(20), isoDaysAgo(3)],
      ['INT-103', 'RC-PHE-003', 'Joint PHE–Power Discom Feeder Review & Phase-Failure Starters', 'Weekly joint coordination desk with MPMKVVCL AE; retrofit auto-cut phase-failure starters on 12 high-burnout OHT borewells.', 'PHE', 'Raisen', 'Goharganj', 'Executive Engineer (PHE Raisen)', 'planned', isoDaysAgo(-21).slice(0, 10), 45.0, 43.0, null, isoDaysAgo(12), isoDaysAgo(1)],
      ['INT-104', 'RC-PHE-004', '48-Hour Post-Monsoon OT Chlorination & OHT Desilting Camp', 'Distribute OT testing kits to GP water committees in Berasia & Budhni; complete bleaching powder dosing audit across 24 OHTs.', 'PHE', 'Bhopal Rural', 'Berasia', 'District Water Quality Chemist', 'in_progress', isoDaysAgo(-5).slice(0, 10), 36.0, 29.0, null, isoDaysAgo(7), isoDaysAgo(1)],
      ['INT-105', 'RC-PHE-005', 'Mandatory Habitation Callback Check Before Reopen Closure', 'Pilot two-step verification call for any ticket with reopen_count >= 1 before final portal closure in Ashta block.', 'PHE', 'Sehore', 'Ashta', 'CM Helpline District Nodal (Sehore)', 'verified', isoDaysAgo(5).slice(0, 10), 64.0, 21.0, null, isoDaysAgo(42), isoDaysAgo(5)],
      ['INT-106', 'RC-PHE-002', 'Unauthorized Bypass Disconnection & Pressure Gauge Audit', 'Inspect Sironj main distribution line for unmetered agricultural bypasses and install 6 tail-end pressure monitors.', 'PHE', 'Vidisha', 'Sironj', 'Assistant Engineer (Sironj)', 'completed', isoDaysAgo(2).slice(0, 10), 49.0, 24.0, null, isoDaysAgo(38), isoDaysAgo(4)],
    ];

    for (const i of interventions) {
      insertIntervention.run(...i);
    }

    const insertAlert = db.prepare(`
      INSERT INTO trend_alerts (
        id, cluster_id, district, block, title, spike_pct, window_days, status, detected_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const alerts = [
      ['ALT-301', 'RC-PHE-004', 'Bhopal Rural', 'Berasia', 'Post-monsoon turbidity & odor complaints surged across 4 OHT habitations', 68, 14, 'open', isoDaysAgo(1)],
      ['ALT-302', 'RC-PHE-001', 'Sehore', 'Nasrullaganj', 'Handpump repeat-failure cluster crossed 50% 30-day reopen threshold', 54, 14, 'acknowledged', isoDaysAgo(2)],
      ['ALT-303', 'RC-PHE-002', 'Vidisha', 'Basoda', 'Tail-end zero-pressure reports clustered along Feeder Line B', 47, 14, 'open', isoDaysAgo(3)],
      ['ALT-304', 'RC-PHE-003', 'Raisen', 'Goharganj', 'Repeated submersible motor burnouts tied to transformer voltage drops', 39, 14, 'acknowledged', isoDaysAgo(4)],
      ['ALT-305', 'RC-PHE-005', 'Sehore', 'Ashta', 'Multi-reopen unverified closure spike (reopen_count >= 2)', 32, 14, 'resolved', isoDaysAgo(9)],
    ];

    for (const a of alerts) {
      insertAlert.run(...a);
    }

    const insertFeedback = db.prepare(`
      INSERT INTO officer_feedback (id, cluster_id, user_id, officer_name, verdict, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const feedbackRows = [
      ['FB-01', 'RC-PHE-001', null, 'AE R. Deshmukh (Sehore)', 'accepted', 'Confirmed during Nasrullaganj field inspection: 9 of 11 repeat handpumps had intact handles but worn leather cup washers.', isoDaysAgo(14)],
      ['FB-02', 'RC-PHE-002', null, 'EE S. Tiwari (Vidisha)', 'accepted', 'Accurate cluster. Tail-end pressure drop in Basoda aligns with broken valve chamber locks on Feeder B.', isoDaysAgo(10)],
      ['FB-03', 'RC-PHE-003', null, 'AE M. Verma (Raisen)', 'refined', 'Refined scope: issue affects 5HP+ rural borewells on agricultural feeders specifically during evening peak hours.', isoDaysAgo(6)],
    ];

    for (const f of feedbackRows) {
      insertFeedback.run(...f);
    }

    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (id, event_type, actor, model_name, summary, guardrail_passed, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const auditRows = [
      ['AUD-001', 'pii_redaction', 'system', null, 'Historical pilot batch ingested (36 grievances): masked 7 phone numbers, names, and emails prior to storage.', 1, isoDaysAgo(15)],
      ['AUD-002', 'ai_inference', 'system', 'gemini-4-hydrogen', 'Clustered 36 de-identified PHE grievances into 5 root-cause clusters across 4 MP pilot districts.', 1, isoDaysAgo(14)],
      ['AUD-003', 'officer_feedback', 'AE R. Deshmukh (Sehore)', null, 'Accepted RC-PHE-001 diagnosis and initiated cylinder extraction drive INT-101.', 1, isoDaysAgo(14)],
      ['AUD-004', 'ai_inference', 'system', 'gemini-4-hydrogen', '14-day emerging trend evaluation flagged +68% turbidity spike in Berasia (Bhopal Rural).', 1, isoDaysAgo(1)],
    ];

    for (const a of auditRows) {
      insertAudit.run(...a);
    }
  });
}
