import requests

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from .rag_service import ask_question


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def chatbot_ask(request):

    question = request.data.get("question", "").strip()

    # Recent messages from the app, so the bot understands follow-ups
    # such as "how long is it?" or "yes".
    history = request.data.get("history", [])

    if not question:
        return Response(
            {"error": "Please enter a question."},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        result = ask_question(question, history)

        return Response(
            {
                "answer": result["answer"],
                "sources": result["sources"]
            },
            status=status.HTTP_200_OK
        )

    except requests.exceptions.ConnectionError:
        return Response(
            {"error": "Could not connect to Ollama. Please check if Ollama is running."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )

    except requests.exceptions.Timeout:
        return Response(
            {"error": "The AI response timed out. Please try again."},
            status=status.HTTP_504_GATEWAY_TIMEOUT
        )

    except Exception as error:
        print(f"Chatbot error: {error}")

        return Response(
            {"error": "Something went wrong while processing your question."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )