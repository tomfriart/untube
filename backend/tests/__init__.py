"""So "python -m unittest tests.test_x" finds kit.py as "discover -s tests" does."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
