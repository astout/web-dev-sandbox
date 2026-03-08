// This is a placeholder until we implement Cognito
export const getSession = async () => {
  // For development, return a mock session
  return {
    user: {
      isAdmin: true
    }
  };
};
