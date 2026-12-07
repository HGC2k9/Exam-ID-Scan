from typing import Any
from sympy import Rational, sympify


def _is_valid_number_or_expr(val: str) -> bool:
    cleaned = val.strip().replace(",", ".")
    if not cleaned:
        return False
    try:
        expr = sympify(cleaned)
        return expr.is_number or expr.is_Rational or expr.is_Float
    except Exception:
        return False


def verify_question_math(question: dict[str, Any]) -> bool:
    """Kiểm chứng cấu trúc và tính hợp lệ toán học bằng SymPy cho câu hỏi AI sinh."""
    q_type = question.get("question_type")
    options = question.get("options") or {}
    answer = question.get("answer") or {}

    if not question.get("content_latex") or not question.get("solution_latex"):
        return False

    if q_type == "mcq":
        correct = str(answer.get("correct", "")).upper()
        if correct not in {"A", "B", "C", "D"}:
            return False
        if not all(k in options and str(options[k]).strip() for k in ("A", "B", "C", "D")):
            return False
    elif q_type == "true_false":
        if not all(k in options and str(options[k]).strip() for k in ("a", "b", "c", "d")):
            return False
        if not all(isinstance(answer.get(k), bool) for k in ("a", "b", "c", "d")):
            return False
    elif q_type == "short_answer":
        if not _is_valid_number_or_expr(str(answer.get("value", ""))):
            return False
    else:
        return False

    # Nếu AI trả về biểu thức kiểm chứng dạng "lhs == rhs" hoặc "expr - expected"
    sympy_check = question.get("sympy_check")
    if isinstance(sympy_check, dict):
        try:
            expr = sympify(str(sympy_check.get("expr", "")))
            expected = sympify(str(sympy_check.get("expected", "")))
            if Rational(0) != (expr - expected).simplify():
                return False
        except Exception:
            return False

    return True
