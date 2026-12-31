import unittest
from unittest.mock import Mock, call

from heartheartart_timeline.app import Session, open_timeline


class TimelineTests(unittest.TestCase):
    def test_reuses_existing_session(self):
        session = Mock(spec=Session)
        session.open_home.return_value = True
        open_timeline(session, "user", "secret")
        self.assertEqual(session.mock_calls, [call.open_home()])

    def test_signs_in_and_checks_home(self):
        session = Mock(spec=Session)
        session.open_home.side_effect = [False, True]
        open_timeline(session, "user", "secret")
        self.assertEqual(
            session.mock_calls,
            [call.open_home(), call.login("user", "secret"), call.open_home()],
        )

    def test_rejects_unverified_login(self):
        session = Mock(spec=Session)
        session.open_home.return_value = False
        with self.assertRaises(RuntimeError):
            open_timeline(session, "user", "secret")
