"""
Calendar context for the CITC secretary chatbot.

Gives the chatbot a sense of "today" so it can say things like
"that deadline has already passed" or "classes resume in 12 days". """

from datetime import date, datetime

from django.utils import timezone


# ==========================================
# OFFICIAL DATES (edit this list)
# ==========================================
# Copy dates from the OFFICIAL USTP Academic Calendar. Do not guess them.
# The bot only mentions events that are within UPCOMING_WINDOW_DAYS from today
# (and up to 7 days in the past).
#
# Format:
#   {"date": "YYYY-MM-DD", "label": "What happens"},                      one day
#   {"date": "YYYY-MM-DD", "end": "YYYY-MM-DD", "label": "What happens"},  a date range
#
# Example (replace with real dates from the official calendar):
#   {"date": "2027-01-04", "label": "Start of classes, 2nd semester"},

CALENDAR_EVENTS = [
    {"date": "2026-05-24", "label": "Start of Early Enrollment for the First Semester (for incoming freshmen) (Undergraduate, 1st Semester)"},
    {"date": "2026-06-15", "label": "Start of Early Enrollment for the First Semester (for regular upperclassmen, those without a mid-year term class per curriculum) (Undergraduate, 1st Semester)"},
    {"date": "2026-07-28", "end": "2026-08-01", "label": "Application for Petitioned Class (Undergraduate, 1st Semester)"},
    {"date": "2026-08-03", "end": "2026-08-08", "label": "Week of Welcome (WoW) (Undergraduate, 1st Semester)"},
    {"date": "2026-08-06", "end": "2026-08-08", "label": "Adding/Dropping of Subjects for the Undergraduate Level (Undergraduate, 1st Semester)"},
    {"date": "2026-08-08", "label": "ASEAN Day (Undergraduate, 1st Semester)"},
    {"date": "2026-08-10", "label": "START OF CLASSES for all levels (resumption of service for faculty members) (Undergraduate, 1st Semester)"},
    {"date": "2026-08-11", "label": "Faculty Assessment and Evaluation, and CQI-Curriculum Review (Courses Level, POs and PEOs), marked 2nd semester in the calendar (Undergraduate, 1st Semester)"},
    {"date": "2026-08-16", "label": "USTP Charter Day (Undergraduate, 1st Semester)"},
    {"date": "2026-08-17", "end": "2026-10-31", "label": "Application for Graduation (Undergraduate Levels) (Undergraduate, 1st Semester)"},
    {"date": "2026-08-20", "label": "PRAISE Award (Undergraduate, 1st Semester)"},
    {"date": "2026-08-21", "label": "Special Non-Working Day (Ninoy Aquino Day) (Undergraduate, 1st Semester)"},
    {"date": "2026-08-31", "label": "Regular Holiday (National Heroes Day) (Undergraduate, 1st Semester)"},
    {"date": "2026-09-09", "end": "2026-09-12", "label": "Preliminary Examination Period for Undergraduate Level (Undergraduate, 1st Semester)"},
    {"date": "2026-09-18", "label": "Birthday of Dr. Ricardo E. Rotoras (Undergraduate, 1st Semester)"},
    {"date": "2026-09-21", "label": "Announcement of Dean's Listers of the previous semester (Undergraduate, 1st Semester)"},
    {"date": "2026-09-25", "label": "Submission of Enrollment List (Undergraduate, 1st Semester)"},
    {"date": "2026-10-05", "label": "World Teacher's Day (Undergraduate, 1st Semester)"},
    {"date": "2026-10-05", "end": "2026-10-10", "label": "Midterm Examination Period for Undergraduate Level (Undergraduate, 1st Semester)"},
    {"date": "2026-10-19", "end": "2026-10-23", "label": "Faculty Evaluation (Undergraduate, 1st Semester)"},
    {"date": "2026-10-24", "label": "Deadline for Submission of Midterm Grades (Undergraduate, 1st Semester)"},
    {"date": "2026-11-01", "label": "Regular Holiday (All Saints Day) (Undergraduate, 1st Semester)"},
    {"date": "2026-11-02", "label": "Regular Holiday (All Souls Day) (Undergraduate, 1st Semester)"},
    {"date": "2026-11-09", "end": "2026-11-14", "label": "Pre-Final Examination (Undergraduate, 1st Semester)"},
    {"date": "2026-11-09", "end": "2027-04-30", "label": "Admission Application for Incoming Freshmen for the 1st Semester of AY 2027-2028 (Undergraduate, 1st Semester)"},
    {"date": "2026-11-16", "end": "2026-11-17", "label": "Wellness Period (activity days for social, sports, mental awareness, etc.) (Undergraduate, 1st Semester)"},
    {"date": "2026-11-23", "end": "2026-11-28", "label": "Final Examination Period for Graduating students (Undergraduate, 1st Semester)"},
    {"date": "2026-11-30", "label": "Regular Holiday (Bonifacio Day) (Undergraduate, 1st Semester)"},
    {"date": "2026-12-02", "label": "Death Anniversary of Dr. Ricardo E. Rotoras (Undergraduate, 1st Semester)"},
    {"date": "2026-12-08", "label": "Feast of the Immaculate Conception of Mary (holiday) (Undergraduate, 1st Semester)"},
    {"date": "2026-12-09", "end": "2026-12-19", "label": "Final Examination for all levels (non-graduating students) (Undergraduate, 1st Semester)"},
    {"date": "2026-12-18", "label": "University Year-End Assembly and University Fellowship (Undergraduate, 1st Semester)"},
    {"date": "2026-12-19", "label": "Deadline for Submission of Grades of Graduating Students (Undergraduate, 1st Semester)"},
    {"date": "2026-12-20", "label": "Start of Christmas Break for Faculty (Undergraduate, 1st Semester)"},
    {"date": "2027-01-04", "label": "Deadline for Submission of Final Grades of Undergraduate Students (Undergraduate, 1st Semester)"},
    {"date": "2027-01-04", "end": "2027-01-09", "label": "ENROLLMENT Period (Undergraduate, 2nd Semester)"},
    {"date": "2027-01-04", "label": "Faculty Assessment and Evaluation, and CQI-Curriculum Review (Courses Level) for 1st Semester (Undergraduate, 2nd Semester)"},
    {"date": "2027-01-04", "end": "2027-01-06", "label": "Application for Petitioned Class (Undergraduate, 2nd Semester)"},
    {"date": "2027-01-05", "label": "START OF CLASSES for all levels (Undergraduate, 2nd Semester)"},
    {"date": "2027-01-11", "end": "2027-01-13", "label": "Adding/Dropping of Subjects (Undergraduate, 2nd Semester)"},
    {"date": "2027-01-18", "end": "2027-04-03", "label": "Application for Graduation (Undergraduate, 2nd Semester)"},
    {"date": "2027-02-06", "label": "Chinese New Year (Undergraduate, 2nd Semester)"},
    {"date": "2027-02-08", "end": "2027-02-13", "label": "Preliminary Examination Period (Undergraduate, 2nd Semester)"},
    {"date": "2027-02-19", "label": "Submission of Enrollment List (Undergraduate, 2nd Semester)"},
    {"date": "2027-02-24", "end": "2027-02-27", "label": "Students' Sports and Cultural Events (Intramurals) (Undergraduate, 2nd Semester)"},
    {"date": "2027-02-25", "label": "Special Working Holiday (EDSA People Power Revolution Anniversary) (Undergraduate, 2nd Semester)"},
    {"date": "2027-03-09", "label": "Eid al-Fitr (holiday) (Undergraduate, 2nd Semester)"},
    {"date": "2027-03-15", "end": "2027-03-20", "label": "Midterm Examination Period (Undergraduate, 2nd Semester)"},
    {"date": "2027-03-22", "label": "Announcement of Dean's Listers of the previous semester (Undergraduate, 2nd Semester)"},
    {"date": "2027-03-25", "end": "2027-03-27", "label": "Maundy Thursday, Good Friday, and Black Saturday (holidays) (Undergraduate, 2nd Semester)"},
    {"date": "2027-03-29", "end": "2027-04-02", "label": "Faculty Evaluation (Undergraduate, 2nd Semester)"},
    {"date": "2027-04-03", "label": "Deadline for Submission of Midterm Grades (Undergraduate, 2nd Semester)"},
    {"date": "2027-04-09", "label": "Regular Holiday (Araw ng Kagitingan) (Undergraduate, 2nd Semester)"},
    {"date": "2027-04-12", "end": "2027-05-22", "label": "Admission Application for Incoming Grade 11 Senior High School for AY 2027-2028 (Undergraduate, 2nd Semester)"},
    {"date": "2027-04-19", "end": "2027-04-24", "label": "Pre-Final Examination (Undergraduate, 2nd Semester)"},
    {"date": "2027-04-26", "end": "2027-05-03", "label": "Final Examination Period for Graduating students (Undergraduate, 2nd Semester)"},
    {"date": "2027-05-10", "label": "Start of Admission Application for Transferees and Second Coursers for 1st Semester (printed as AY 2026-2027 in the calendar) (Undergraduate, 2nd Semester)"},
    {"date": "2027-05-13", "end": "2027-05-20", "label": "Final Examination (non-graduating students) (Undergraduate, 2nd Semester)"},
    {"date": "2027-05-15", "label": "Deadline for Submission of Grades of Graduating Students (Undergraduate, 2nd Semester)"},
    {"date": "2027-05-28", "label": "Deadline for Submission of Final Grades of non-graduating students (Undergraduate, 2nd Semester)"},
    {"date": "2027-05-29", "label": "Last Day of Service for Faculty Members (Undergraduate, 2nd Semester)"},
    {"date": "2027-05-30", "end": "2027-08-08", "label": "Teacher's Leave (Undergraduate, 2nd Semester)"},
    {"date": "2027-06-03", "end": "2027-06-08", "label": "ENROLLMENT Period for Undergraduate Level (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-06-05", "label": "START OF CLASSES for all levels (resumption of service for faculty members) (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-06-05", "end": "2027-06-08", "label": "Application for Petitioned Class (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-06-12", "label": "Regular Holiday (Philippine Independence Day) (Undergraduate, 2nd Semester)"},
    {"date": "2027-06-14", "end": "2027-06-22", "label": "Commencement and Recognition Exercises (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-06-24", "end": "2027-07-10", "label": "Application for Graduation (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-06-28", "end": "2027-07-03", "label": "Midterm Examination Period (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-07-04", "label": "Submission of Promotional List (Undergraduate, 2nd Semester)"},
    {"date": "2027-07-07", "label": "Submission of the list of Graduates (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-07-10", "label": "Deadline for Submission of Midterm Grades (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-07-16", "end": "2027-07-22", "label": "Final Examination for all levels (non-graduating students) (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-07-24", "label": "Submission of Enrollment List (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-07-28", "label": "Deadline for Submission of Final Grades of Undergraduate (non-graduating) students (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-08-08", "label": "ASEAN Day (Undergraduate, 2nd Semester)"},
    {"date": "2027-08-09", "label": "Resumption of Service for Faculty Members and Start of Classes for AY 2027-2028 (Undergraduate, Mid-Year Term 2027)"},
    {"date": "2027-09-06", "label": "Submission of Promotional List (Undergraduate, Mid-Year Term 2027)"},
]

UPCOMING_WINDOW_DAYS = 60


# ==========================================
# TODAY
# ==========================================

def _now():
    """Local time. Falls back to the server clock if USE_TZ is False."""
    try:
        return timezone.localtime()
    except ValueError:
        return datetime.now()


def today():
    return _now().date()


def today_text():
    d = today()
    return f"{d.strftime('%A, %B')} {d.day}, {d.year}"


def time_greeting():
    hour = _now().hour

    if hour < 12:
        return "Good morning"
    if hour < 18:
        return "Good afternoon"
    return "Good evening"


# ==========================================
# ACADEMIC TERM (typical pattern only)
# ==========================================

def academic_term(d=None):
    """
    Typical Philippine university pattern:
      Aug-Dec -> 1st semester of AY (year-year+1)
      Jan-May -> 2nd semester of AY (year-1-year)
      Jun-Jul -> summer / term break
    This is only a guess. The official calendar always wins.
    """
    d = d or today()

    if d.month >= 8:
        return f"1st Semester, A.Y. {d.year}-{d.year + 1}"

    if d.month <= 5:
        return f"2nd Semester, A.Y. {d.year - 1}-{d.year}"

    return f"Summer / term break, A.Y. {d.year - 1}-{d.year}"


# ==========================================
# OFFICIAL EVENTS NEAR TODAY
# ==========================================

def _parse_event(event):
    try:
        start = date.fromisoformat(event["date"])
        end = date.fromisoformat(event["end"]) if event.get("end") else start
    except (KeyError, ValueError, TypeError):
        return None

    return start, end


def upcoming_events():
    """Events happening now, or starting within the window (a range counts while it runs)."""
    current = today()
    found = []

    for event in CALENDAR_EVENTS:
        parsed = _parse_event(event)

        if not parsed:
            continue

        start, end = parsed

        # Skip events that ended over a week ago or start beyond the window.
        if (end - current).days < -7:
            continue

        if (start - current).days > UPCOMING_WINDOW_DAYS:
            continue

        found.append((start, end, event.get("label", "")))

    found.sort(key=lambda item: (item[0], item[1]))

    return found


def has_calendar_events():
    return bool(upcoming_events())


def _range_text(start, end):
    if start == end:
        return f"{start.strftime('%B')} {start.day}, {start.year}"

    if start.year == end.year and start.month == end.month:
        return f"{start.strftime('%B')} {start.day}-{end.day}, {start.year}"

    return (
        f"{start.strftime('%B')} {start.day}, {start.year} to "
        f"{end.strftime('%B')} {end.day}, {end.year}"
    )


def _when_text(start, end, current):
    if start <= current <= end:
        return "today" if start == end else "happening now"

    if start > current:
        days = (start - current).days
        unit = "day" if days == 1 else "days"
        return f"in {days} {unit}" if start == end else f"starts in {days} {unit}"

    days = (current - end).days
    unit = "day" if days == 1 else "days"
    return f"{days} {unit} ago"


def calendar_events_text():
    current = today()
    lines = []

    for start, end, label in upcoming_events():
        lines.append(
            f"- {_range_text(start, end)}: {label} "
            f"({_when_text(start, end, current)})"
        )

    return "\n".join(lines)


def current_calendar_context():
    """Text block placed inside the chatbot's instructions."""
    text = (
        f"Today is {today_text()}.\n"
        f"Typical term at this time of year: {academic_term()} "
        f"(a general pattern only, not an official date)."
    )

    events = calendar_events_text()

    if events:
        text += (
            "\nOfficial calendar dates near today "
            "(entered by the system administrator):\n" + events
        )

    return text