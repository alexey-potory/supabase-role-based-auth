import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import { useAuth } from './auth/hooks/useAuth';
import { Policies } from './auth/policies/policies';
import { signOut } from './auth/services/authService';
import { ProtectedRoutes } from './auth/components/ProtectedRoutes.tsx';

function AuthButtons() {
    const { user, isAuthenticated, initialized, signIn } = useAuth();

    const handleSignIn = async () => {
        if (initialized && !isAuthenticated) {
            await signIn('fake@mail.com', '123456');
        }
    };

    const handleSignOut = async () => {
        if (initialized && isAuthenticated) {
            await signOut();
        }
    };

    return (
        <div style={{ marginBottom: '1rem' }}>
            {!isAuthenticated ? (
                <button onClick={handleSignIn}>Sign In</button>
            ) : (
                <button onClick={handleSignOut}>Sign Out</button>
            )}
            {user && <span style={{ marginLeft: '1rem' }}>{user.email}</span>}
        </div>
    );
}

export default function App() {
    return (
        <Router>
            <Routes>
                <Route path="/" element={<p>Welcome to the main page!</p>} />

                <Route path="/login" element={<AuthButtons />} />
                <Route path="/403" element={<p>You're unauthorized to access this page.</p>} />

                <Route element={<ProtectedRoutes policy={Policies.adminOrModerator}/>}>
                    <Route path="/management/users" element={<p>Management: Users</p>} />
                    <Route path="/management/posts" element={<p>Management: Posts</p>} />
                </Route>
            </Routes>
        </Router>
    );
}
