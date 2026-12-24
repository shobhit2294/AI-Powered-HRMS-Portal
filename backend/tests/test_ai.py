from app.services.ai.policy_service import parse_grounded_answer
from app.services.ai.resume_service import verify_resume_evidence


def test_policy_citation_must_exist_on_cited_page():
    pages = ["Annual leave\nEmployees receive 12 days.", "Sick leave\nEmployees receive 8 days."]
    grounded = parse_grounded_answer('{"answer":"12 days","citations":[{"page":1,"section":"Annual leave","quote":"Employees receive 12 days."}]}', pages)
    fabricated = parse_grounded_answer('{"answer":"30 days","citations":[{"page":1,"section":"Annual leave","quote":"Employees receive 30 days."}]}', pages)
    assert grounded["citation"]["page"] == 1
    assert fabricated == {"answer": "I don't know.", "citation": None}


def test_resume_evidence_must_match_a_complete_source_line():
    text = "Python developer\nBuilt APIs with FastAPI\nWorked with Postgres"
    requirements = ["FastAPI experience", "Kubernetes experience"]
    results = [{"requirement": "FastAPI experience", "supported": True, "evidence": "Built APIs with FastAPI"}, {"requirement": "Kubernetes experience", "supported": True, "evidence": "Built scalable Kubernetes platform"}]
    verified = verify_resume_evidence(text, requirements, results)
    assert verified[0]["supported"] is True
    assert verified[1] == {"requirement": "Kubernetes experience", "supported": False, "evidence": None}
