from sqlalchemy import Column, Integer, String, Text, Date, Float, BigInteger
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()

class Movie(Base):
    __tablename__ = 'movies'

    id = Column(Integer, primary_key=True, autoincrement=True)
    title = Column(String(255), nullable=False)
    original_title = Column(String(255))
    release_date = Column(Date)
    genre = Column(String(255))    
    description = Column(Text)       
    tagline = Column(Text)          
    keywords = Column(Text)          
    director = Column(String(100))
    cast_members = Column(Text)        
    runtime = Column(Integer)          
    age_rating = Column(String(10))    
    vote_average = Column(Float)       
    vote_count = Column(Integer)       
    poster_path = Column(Text)         
    language = Column(String(50))
    country = Column(String(100))
    revenue = Column(BigInteger)       

    def __repr__(self):
        return f"<Movie(title='{self.title}', director='{self.director}')>"