#!/bin/bash
API="http://localhost:8008"
PASS=0
FAIL=0

# Login
echo "========================================="
echo "  TESTING ALL FEATURES"
echo "========================================="
echo ""

echo "[1/9] AUTH LOGIN"
LOGIN=$(curl -s "$API/auth/login" -H "Content-Type: application/json" -d '{"password":"changeme123"}')
TOKEN=$(echo "$LOGIN" | python -c "import sys,json; print(json.load(sys.stdin)['data']['token'])" 2>/dev/null)
if [ -n "$TOKEN" ]; then
  echo "  PASS - Got token"
  PASS=$((PASS+1))
else
  echo "  FAIL - No token"
  FAIL=$((FAIL+1))
  exit 1
fi

AUTH="Authorization: Bearer $TOKEN"

# Profile GET
echo ""
echo "[2/9] PROFILE GET"
PROFILE=$(curl -s "$API/profile" -H "$AUTH")
PNAME=$(echo "$PROFILE" | python -c "import sys,json; print(json.load(sys.stdin)['data'].get('fullName',''))" 2>/dev/null)
if echo "$PROFILE" | python -c "import sys,json; d=json.load(sys.stdin); assert d.get('success') and 'data' in d" 2>/dev/null; then
  echo "  PASS - Profile loaded (fullName='$PNAME')"
  PASS=$((PASS+1))
else
  echo "  FAIL - Profile response invalid"
  FAIL=$((FAIL+1))
fi

# CV List
echo ""
echo "[3/9] CV LIST (with enrichment)"
CVLIST=$(curl -s "$API/cv" -H "$AUTH")
CV_COUNT=$(echo "$CVLIST" | python -c "import sys,json; d=json.load(sys.stdin); print(len(d['data']))" 2>/dev/null)
CV_TYPE=$(echo "$CVLIST" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data'][0]['cvType'] if d['data'] else 'none')" 2>/dev/null)
CV_JOB=$(echo "$CVLIST" | python -c "import sys,json; d=json.load(sys.stdin); print('job' in d['data'][0] if d['data'] else False)" 2>/dev/null)
if [ "$CV_COUNT" -ge 1 ] && [ "$CV_TYPE" = "primary" ] && [ "$CV_JOB" = "True" ]; then
  echo "  PASS - $CV_COUNT CVs, type=$CV_TYPE, has job field"
  PASS=$((PASS+1))
else
  echo "  FAIL - count=$CV_COUNT type=$CV_TYPE hasJob=$CV_JOB"
  FAIL=$((FAIL+1))
fi

# CV Active
echo ""
echo "[4/9] CV ACTIVE"
CVACTIVE=$(curl -s "$API/cv/active" -H "$AUTH")
ACTIVE_OK=$(echo "$CVACTIVE" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['isActive'] and d['data']['cvType']=='primary')" 2>/dev/null)
if [ "$ACTIVE_OK" = "True" ]; then
  echo "  PASS - Active primary CV found"
  PASS=$((PASS+1))
else
  echo "  FAIL - $ACTIVE_OK"
  FAIL=$((FAIL+1))
fi

# CV Set Primary
echo ""
echo "[5/9] CV SET-PRIMARY"
SETPRIM=$(curl -s -X PATCH "$API/cv/1/set-primary" -H "$AUTH" -H "Content-Type: application/json")
SETPRIM_OK=$(echo "$SETPRIM" | python -c "import sys,json; d=json.load(sys.stdin); print(d['success'])" 2>/dev/null)
if [ "$SETPRIM_OK" = "True" ]; then
  echo "  PASS - Set primary works"
  PASS=$((PASS+1))
else
  echo "  FAIL - $SETPRIM_OK"
  FAIL=$((FAIL+1))
fi

# Save Job
echo ""
echo "[6/9] SAVE JOB"
SAVEJOB=$(curl -s "$API/jobs" -H "$AUTH" -H "Content-Type: application/json" -X POST -d '{
  "company":"Test Corp",
  "role":"QA Engineer",
  "location":"Remote",
  "jobUrl":"https://example.com/job",
  "jobDescription":"We are looking for a QA Engineer with 3+ years experience in Cypress automation, API testing with Postman, JIRA, and Agile methodologies. Must have experience with CI/CD pipelines, JavaScript, and regression testing. Nice to have: Python, Selenium, Docker, Kubernetes.",
  "platform":"test"
}')
JOB_ID=$(echo "$SAVEJOB" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['id'])" 2>/dev/null)
if [ -n "$JOB_ID" ]; then
  echo "  PASS - Job saved with ID: $JOB_ID"
  PASS=$((PASS+1))
else
  echo "  FAIL - Could not save job"
  FAIL=$((FAIL+1))
  exit 1
fi

# ATS Analysis
echo ""
echo "[7/9] ATS ANALYSIS (with criteria scores)"
echo "  Calling Gemini AI... (may take 10-30s)"
ATS=$(curl -s --max-time 60 "$API/jobs/$JOB_ID/ats" -H "$AUTH" -H "Content-Type: application/json" -X POST -d '{}')
ATS_SCORE=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['score'])" 2>/dev/null)
ATS_KW=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['scoreKeywordMatch'])" 2>/dev/null)
ATS_EXP=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['scoreExperience'])" 2>/dev/null)
ATS_EDU=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['scoreEducation'])" 2>/dev/null)
ATS_FMT=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['scoreFormat'])" 2>/dev/null)
ATS_VERB=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['scoreActionVerbs'])" 2>/dev/null)
ATS_ID=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['id'])" 2>/dev/null)
KW_GAPS=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(len(d['data']['keywordGaps']))" 2>/dev/null)
SUGG=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(len(d['data']['suggestions']))" 2>/dev/null)
REWRITES=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(len(d['data']['bulletRewrites']))" 2>/dev/null)

if [ -n "$ATS_SCORE" ] && [ "$ATS_SCORE" != "None" ] && [ -n "$ATS_KW" ] && [ "$ATS_KW" != "None" ]; then
  echo "  PASS - Score: $ATS_SCORE%"
  echo "    Keywords:    $ATS_KW  | Experience: $ATS_EXP"
  echo "    Education:   $ATS_EDU | Format:     $ATS_FMT"
  echo "    ActionVerbs: $ATS_VERB"
  echo "    Gaps: $KW_GAPS | Suggestions: $SUGG | Rewrites: $REWRITES"
  PASS=$((PASS+1))
else
  echo "  FAIL - score=$ATS_SCORE kw=$ATS_KW"
  echo "  Raw: $(echo $ATS | head -c 300)"
  FAIL=$((FAIL+1))
fi

# ATS Create Optimized CV
echo ""
echo "[8/9] ATS CREATE OPTIMIZED CV (with re-scoring)"
if [ -n "$ATS_ID" ] && [ "$ATS_ID" != "None" ]; then
  # Get keywords and suggestions for the request
  KEYWORDS_JSON=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(json.dumps(d['data']['keywordGaps'][:3]))" 2>/dev/null)
  SUGG_JSON=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(json.dumps(d['data']['suggestions'][:2]))" 2>/dev/null)
  REWRITES_JSON=$(echo "$ATS" | python -c "import sys,json; d=json.load(sys.stdin); print(json.dumps(d['data']['bulletRewrites'][:2]))" 2>/dev/null)

  echo "  Creating optimized CV with selected items... (may take 20-40s)"
  OPTCV=$(curl -s --max-time 90 "$API/jobs/$JOB_ID/ats/create-cv" -H "$AUTH" -H "Content-Type: application/json" -X POST -d "{
    \"analysisId\": $ATS_ID,
    \"selectedKeywords\": $KEYWORDS_JSON,
    \"selectedSuggestions\": $SUGG_JSON,
    \"selectedBulletRewrites\": $REWRITES_JSON
  }")

  OPT_PDF=$(echo "$OPTCV" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['optimizedPdfUrl'])" 2>/dev/null)
  OPT_SCORE=$(echo "$OPTCV" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['optimizedScore'])" 2>/dev/null)
  OPT_KW=$(echo "$OPTCV" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['optimizedScoreKeywordMatch'])" 2>/dev/null)
  OPT_CVID=$(echo "$OPTCV" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['optimizedCvId'])" 2>/dev/null)

  if [ -n "$OPT_PDF" ] && [ "$OPT_PDF" != "None" ] && [ -n "$OPT_SCORE" ] && [ "$OPT_SCORE" != "None" ]; then
    echo "  PASS - Optimized CV created"
    echo "    PDF: $OPT_PDF"
    echo "    Optimized Score: $OPT_SCORE% (was $ATS_SCORE%)"
    echo "    Opt Keywords: $OPT_KW | CV Record ID: $OPT_CVID"
    PASS=$((PASS+1))

    # Verify secondary CV appears in CV list
    echo "  Checking CV list for secondary CV..."
    CVLIST2=$(curl -s "$API/cv" -H "$AUTH")
    SEC_COUNT=$(echo "$CVLIST2" | python -c "import sys,json; d=json.load(sys.stdin); print(len([c for c in d['data'] if c['cvType']=='secondary']))" 2>/dev/null)
    SEC_JOB=$(echo "$CVLIST2" | python -c "import sys,json; d=json.load(sys.stdin); sec=[c for c in d['data'] if c['cvType']=='secondary']; print(sec[0]['job'] if sec else 'none')" 2>/dev/null)
    echo "    Secondary CVs in list: $SEC_COUNT | Job info: $SEC_JOB"
  else
    echo "  FAIL - PDF=$OPT_PDF Score=$OPT_SCORE"
    echo "  Raw: $(echo $OPTCV | head -c 500)"
    FAIL=$((FAIL+1))
  fi
else
  echo "  SKIP - No ATS analysis ID"
  FAIL=$((FAIL+1))
fi

# Cover Letter
echo ""
echo "[9/9] COVER LETTER GENERATION"
echo "  Calling Gemini AI... (may take 10-20s)"
CL=$(curl -s --max-time 60 "$API/jobs/$JOB_ID/cover-letter" -H "$AUTH" -H "Content-Type: application/json" -X POST -d '{"customInstructions":"Keep it brief, 3 paragraphs max"}')
CL_CONTENT=$(echo "$CL" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['content'][:100] if d.get('success') else 'FAIL: '+str(d.get('error','unknown')))" 2>/dev/null)
CL_PDF=$(echo "$CL" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['pdfUrl'] if d.get('success') else 'none')" 2>/dev/null)

if [ -n "$CL_CONTENT" ] && [[ "$CL_CONTENT" != FAIL* ]]; then
  echo "  PASS - Cover letter generated"
  echo "    Preview: ${CL_CONTENT}..."
  echo "    PDF: $CL_PDF"
  PASS=$((PASS+1))
else
  echo "  FAIL - $CL_CONTENT"
  FAIL=$((FAIL+1))
fi

# Autofill
echo ""
echo "[BONUS] AUTOFILL GENERATE"
echo "  Calling Gemini AI... (may take 10-20s)"
AF=$(curl -s --max-time 60 "$API/autofill/generate" -H "$AUTH" -H "Content-Type: application/json" -X POST -d '{
  "fields": [
    {"index":0,"tag":"input","type":"text","name":"full_name","id":"name","placeholder":"Full Name","label":"Full Name","ariaLabel":"","autocomplete":"name","currentValue":"","required":true},
    {"index":1,"tag":"input","type":"email","name":"email","id":"email","placeholder":"Email","label":"Email Address","ariaLabel":"","autocomplete":"email","currentValue":"","required":true},
    {"index":2,"tag":"input","type":"tel","name":"phone","id":"phone","placeholder":"Phone","label":"Phone Number","ariaLabel":"","autocomplete":"tel","currentValue":"","required":false},
    {"index":3,"tag":"input","type":"url","name":"linkedin","id":"linkedin","placeholder":"LinkedIn URL","label":"LinkedIn Profile","ariaLabel":"","autocomplete":"","currentValue":"","required":false}
  ],
  "pageUrl":"https://example.com/apply",
  "pageTitle":"Test Job Application"
}')
AF_VALS=$(echo "$AF" | python -c "import sys,json; d=json.load(sys.stdin); print(len(d['data']['values']))" 2>/dev/null)
AF_SID=$(echo "$AF" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['sessionId'])" 2>/dev/null)
if [ -n "$AF_VALS" ] && [ "$AF_VALS" != "None" ] && [ "$AF_VALS" -ge 1 ]; then
  echo "  PASS - Filled $AF_VALS fields, sessionId=$AF_SID"

  # Confirm session
  CONFIRM=$(curl -s -X POST "$API/autofill/confirm/$AF_SID" -H "$AUTH")
  CONF_OK=$(echo "$CONFIRM" | python -c "import sys,json; print(json.load(sys.stdin)['success'])" 2>/dev/null)
  echo "  Confirm: $CONF_OK"

  # Insights
  INSIGHTS=$(curl -s "$API/autofill/insights" -H "$AUTH")
  INS_SESSIONS=$(echo "$INSIGHTS" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['totalSessions'])" 2>/dev/null)
  INS_RATE=$(echo "$INSIGHTS" | python -c "import sys,json; d=json.load(sys.stdin); print(d['data']['avgFillRate'])" 2>/dev/null)
  echo "  Insights: sessions=$INS_SESSIONS avgFillRate=$INS_RATE%"
  PASS=$((PASS+1))
else
  echo "  FAIL - vals=$AF_VALS"
  echo "  Raw: $(echo $AF | head -c 300)"
  FAIL=$((FAIL+1))
fi

echo ""
echo "========================================="
echo "  RESULTS: $PASS PASSED / $FAIL FAILED"
echo "========================================="
