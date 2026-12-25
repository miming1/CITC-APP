"""
Ask the CITC chatbot a question from the terminal (replaces test_rag_handbook.py).

Put this file in:  backend/api/management/commands/ask_chatbot.py
Also create two EMPTY files so Django can find it:
    backend/api/management/__init__.py
    backend/api/management/commands/__init__.py

Usage (from the backend folder):
    python manage.py ask_chatbot "What is LOA?"
    python manage.py ask_chatbot "What is LOA?" --then "how long is it?" --then "yes"

Each --then is a follow-up message, so you can test conversations.
"""

from django.core.management.base import BaseCommand

from api.rag_service import ask_question


class Command(BaseCommand):
    help = "Ask the CITC chatbot a question (for testing)."

    def add_arguments(self, parser):
        parser.add_argument("question", help="The first question to ask.")
        parser.add_argument(
            "--then",
            action="append",
            default=[],
            help="A follow-up message. Can be repeated.",
        )

    def handle(self, *args, **options):
        messages = [options["question"]] + options["then"]
        history = []

        for text in messages:
            self.stdout.write(f"\nStudent: {text}")

            result = ask_question(text, history)

            self.stdout.write(f"\nBot: {result['answer']}")

            if result["sources"]:
                self.stdout.write("\nSources:")

                for source in result["sources"]:
                    self.stdout.write(f"- {source['label']}")

            self.stdout.write("\n" + "-" * 60)

            history.append({"sender": "user", "text": text})
            history.append({"sender": "bot", "text": result["answer"]})