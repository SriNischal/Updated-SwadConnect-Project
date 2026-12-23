"""Local admin provisioning; no publicly exposed admin registration."""
import argparse
import getpass
from .db import initialize, transaction
from .security import create_user

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("command",choices=["admin"])
    parser.add_argument("--email",required=True)
    parser.add_argument("--name",default="SwadConnect Administrator")
    args=parser.parse_args()
    password=getpass.getpass("Admin password (8+ characters): ")
    if password!=getpass.getpass("Confirm password: "):parser.error("Passwords do not match")
    initialize()
    with transaction(True) as db:create_user(db,args.email,args.name,password,"admin")
    print("Admin account created. Sign in using the email and password you entered.")

if __name__=="__main__":main()
