import AuthForm from "../../components/forms/AuthForm";

const LoginPage = (props) => {
    return <AuthForm mode="login" {...props} />;
};

export default LoginPage;