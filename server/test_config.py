import io
import os
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

from server.config import load_local_environment


class LocalConfigurationTests(unittest.TestCase):
    def test_local_file_loads_without_printing_and_preserves_literal_secret(self):
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {}, clear=True):
            path = Path(folder) / '.env'
            path.write_text('\ufeffOPENAI_API_KEY="synthetic-${UNCHANGED}#value"\nOPENAI_MODEL=synthetic-model\n', encoding='utf-8')
            output = io.StringIO()
            with redirect_stdout(output), redirect_stderr(output):
                load_local_environment(path)
            self.assertEqual(os.environ['OPENAI_API_KEY'], 'synthetic-${UNCHANGED}#value')
            self.assertEqual(os.environ['OPENAI_MODEL'], 'synthetic-model')
            self.assertEqual(output.getvalue(), '')

    def test_deployment_values_win_over_local_file(self):
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {'OPENAI_API_KEY': 'deployed-synthetic'}, clear=True):
            path = Path(folder) / '.env'
            path.write_text('OPENAI_API_KEY=local-synthetic\n', encoding='utf-8')
            load_local_environment(path)
            self.assertEqual(os.environ['OPENAI_API_KEY'], 'deployed-synthetic')

    def test_explicit_missing_file_does_not_search_parent_directory(self):
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {}, clear=True):
            (Path(folder) / '.env').write_text('OPENAI_API_KEY=parent-synthetic\n', encoding='utf-8')
            load_local_environment(Path(folder) / 'missing' / '.env')
            self.assertNotIn('OPENAI_API_KEY', os.environ)
